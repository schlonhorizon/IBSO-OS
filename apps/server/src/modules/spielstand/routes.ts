import { zValidator } from "@hono/zod-validator";
import { pinLoginSchema } from "@ibso/shared";
import { saveIdSchema, saveUploadSchema } from "@ibso/shared/savegame";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../core/app.ts";
import { authError } from "../../core/auth/session.ts";
import {
  archiveSave,
  assignProfile,
  clearProfile,
  deleteSave,
  listPlayers,
  listSaves,
  readSave,
  registerPlayers,
} from "./service.ts";

const notFound = authError("save_not_found", "Spielstand nicht gefunden.");
const invalidUpload = authError(
  "invalid_input",
  "Der Spielstand-Auszug ist ungültig.",
);
const validateId = zValidator("param", saveIdSchema, (result, c) => {
  if (!result.success)
    return c.json(
      authError("invalid_input", "Ungültige Spielstandnummer."),
      400,
    );
});

const validatePlayerId = zValidator("param", saveIdSchema, (result, c) => {
  if (!result.success)
    return c.json(authError("invalid_input", "Ungültige Spielernummer."), 400);
});
const assignSchema = pinLoginSchema.pick({ slug: true }).strict();
const adminOnly = authError(
  "admin_required",
  "Nur die Verwaltung darf Spieler zuordnen.",
);
const playerNotFound = authError("player_not_found", "Spieler nicht gefunden.");

export const router = new Hono<AppEnv>()
  .post(
    "/saves",
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: (c) =>
        c.json(
          authError("invalid_input", "Der Spielstand-Auszug ist zu groß."),
          413,
        ),
    }),
    zValidator("json", saveUploadSchema, (result, c) => {
      if (!result.success) return c.json(invalidUpload, 400);
    }),
    (c) => {
      const { db, profile, emit } = c.var;
      const upload = c.req.valid("json");
      return db.transaction(
        () => {
          const saved = archiveSave(db, upload, profile.id);
          if (saved.status === "duplicate") {
            return c.json(
              {
                ...authError("duplicate_save", "Bereits im Archiv"),
                id: saved.id,
              },
              409,
            );
          }
          registerPlayers(db, upload);
          emit("spielstand.save_uploaded", {
            actorId: profile.id,
            subjectType: "spielstand_save",
            subjectId: saved.id,
            data: { snapshot: upload.snapshot, uploadedAt: saved.uploadedAt },
          });
          return c.json({ id: saved.id }, 201);
        },
        { behavior: "immediate" },
      );
    },
  )
  .get("/players", (c) =>
    c.json({ players: listPlayers(c.var.db, c.var.profile.isAdmin) }),
  )
  .put(
    "/players/:id/profile",
    validatePlayerId,
    zValidator("json", assignSchema, (result, c) => {
      if (!result.success)
        return c.json(authError("invalid_input", "Ungültiges Profil."), 400);
    }),
    (c) => {
      const { db, profile } = c.var;
      if (!profile.isAdmin) return c.json(adminOnly, 403);
      const { id } = c.req.valid("param");
      const result = assignProfile(db, id, c.req.valid("json").slug);
      switch (result.status) {
        case "player_not_found":
          return c.json(playerNotFound, 404);
        case "profile_not_found":
          return c.json(
            authError("profile_not_found", "Profil nicht gefunden."),
            404,
          );
        case "profile_taken":
          return c.json(
            authError(
              "profile_taken",
              "Dieses Profil ist bereits einem anderen Spieler zugeordnet.",
            ),
            409,
          );
        default:
          return c.json({ id }, 200);
      }
    },
  )
  .delete("/players/:id/profile", validatePlayerId, (c) => {
    const { db, profile } = c.var;
    if (!profile.isAdmin) return c.json(adminOnly, 403);
    const { id } = c.req.valid("param");
    return clearProfile(db, id)
      ? c.json({ id }, 200)
      : c.json(playerNotFound, 404);
  })
  .get("/saves", (c) => c.json({ saves: listSaves(c.var.db) }))
  .get("/saves/:id", validateId, (c) => {
    const save = readSave(c.var.db, c.req.valid("param").id);
    return save ? c.json({ save }, 200) : c.json(notFound, 404);
  })
  .delete("/saves/:id", validateId, (c) => {
    const { db, profile, emit } = c.var;
    if (!profile.isAdmin)
      return c.json(
        authError(
          "admin_required",
          "Nur die Verwaltung darf Spielstände löschen.",
        ),
        403,
      );
    const { id } = c.req.valid("param");
    return db.transaction(
      () => {
        if (!deleteSave(db, id)) return c.json(notFound, 404);
        emit("spielstand.save_deleted", {
          actorId: profile.id,
          subjectType: "spielstand_save",
          subjectId: id,
          data: {},
        });
        return c.json({ id }, 200);
      },
      { behavior: "immediate" },
    );
  });
