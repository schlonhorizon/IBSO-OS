import { zValidator } from "@hono/zod-validator";
import { saveIdSchema, saveUploadSchema } from "@ibso/shared/savegame";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../core/app.ts";
import { authError } from "../../core/auth/session.ts";
import { archiveSave, deleteSave, listSaves, readSave } from "./service.ts";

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
