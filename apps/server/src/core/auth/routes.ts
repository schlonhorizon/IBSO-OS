import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { zValidator } from "@hono/zod-validator";
import {
  createProfileSchema,
  pinChangeSchema,
  pinLoginSchema,
  profilePhotoMaxBytes,
  profilePhotoSize,
  resetRequestSchema,
  rudolfSlug,
  selectSkinSchema,
} from "@ibso/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import sharp from "sharp";
import type { AppDatabase } from "../../db/client.ts";
import { profilePhotos, profiles, sessions } from "../../db/schema.ts";
import type { AppEnv } from "../app.ts";
import { createBackup } from "../backups.ts";
import { listUnlockedSkins, selectSkin } from "../skins.ts";
import { attemptLogin, changePin } from "./login.ts";
import { clearedLock, hashPin, setStartPin } from "./pins.ts";
import {
  authError,
  type createSessionAuth,
  profileFields,
  requirePersonalPin,
  sessionRequired,
} from "./session.ts";

const limitJsonBody = bodyLimit({
  maxSize: 16 * 1024,
  onError: (c) =>
    c.json(authError("body_too_large", "Die Anfrage ist zu groß."), 413),
});

function lockedProfile(lockedUntil: string) {
  return {
    ...authError("profile_locked", "Das Profil ist vorübergehend gesperrt."),
    lockedUntil,
  };
}

export function publicAuthRoutes(
  db: AppDatabase,
  auth: ReturnType<typeof createSessionAuth>,
) {
  return new Hono<AppEnv>()
    .get("/me", async (c) => {
      // A session 401 here causes Chromium to discard cached Basic Auth credentials.
      const profile = await auth.getSessionProfile(c);
      return c.json(
        profile
          ? { authenticated: true as const, profile }
          : { authenticated: false as const },
      );
    })
    .get("/profiles", (c) =>
      c.json({
        profiles: db
          .select(profileFields)
          .from(profiles)
          .where(eq(profiles.canLogin, true))
          .orderBy(sql`${profiles.slug} = ${rudolfSlug}`, asc(profiles.name))
          .all(),
      }),
    )
    .get("/photos/:slug", (c) => {
      const photo = db
        .select({ jpeg: profilePhotos.jpeg })
        .from(profilePhotos)
        .innerJoin(profiles, eq(profilePhotos.profileId, profiles.id))
        .where(
          and(
            eq(profiles.slug, c.req.param("slug")),
            eq(profiles.canLogin, true),
          ),
        )
        .get();
      if (!photo) {
        return c.json(
          authError("photo_not_found", "Profilfoto nicht gefunden."),
          404,
        );
      }
      return c.body(new Uint8Array(photo.jpeg), 200, {
        "Content-Type": "image/jpeg",
      });
    })
    .post(
      "/login",
      limitJsonBody,
      zValidator("json", pinLoginSchema, (result, c) => {
        if (!result.success) {
          return c.json(
            authError(
              "invalid_input",
              "Bitte ein Profil und eine 4-stellige PIN eingeben.",
            ),
            400,
          );
        }
      }),
      async (c) => {
        const { slug, pin } = c.req.valid("json");
        const previousSession = await auth.readCookie(c);
        const result = await attemptLogin(
          db,
          slug,
          pin,
          previousSession,
          c.req.header("User-Agent"),
        );
        if (result.status !== "success") {
          await c.var.emit("auth.failed", {
            actorId: result.actorId,
            subjectType: "profile",
            subjectId: result.actorId,
            data: { reason: result.status },
          });
          if (result.status === "locked") {
            return c.json(lockedProfile(result.lockedUntil), 423);
          }
          return c.json(
            authError(
              "invalid_pin",
              "PIN ungültig oder noch nicht eingerichtet.",
            ),
            403,
          );
        }
        await c.var.emit("session.started", {
          actorId: result.profile.id,
          subjectType: "profile",
          subjectId: result.profile.id,
        });
        await auth.issueCookie(c, result.sessionId);
        return c.json({ profile: result.profile });
      },
    );
}

export function sessionRoutes(
  db: AppDatabase,
  auth: ReturnType<typeof createSessionAuth>,
) {
  return new Hono<AppEnv>()
    .route("/", skinRoutes(db))
    .post("/logout", (c) => {
      db.delete(sessions).where(eq(sessions.id, c.var.sessionId)).run();
      auth.clearCookie(c);
      return c.body(null, 204);
    })
    .post(
      "/pin",
      limitJsonBody,
      async (c, next) => {
        if (c.var.profile.slug === rudolfSlug) {
          return c.json(
            authError(
              "forbidden",
              "Die PIN des Gemeinschaftskontos kann nur die Verwaltung ändern.",
            ),
            403,
          );
        }
        await next();
      },
      zValidator("json", pinChangeSchema, (result, c) => {
        if (!result.success) {
          return c.json(
            authError("invalid_input", "Die PIN muss 4 Ziffern haben."),
            400,
          );
        }
      }),
      async (c) => {
        const { pin, currentPin } = c.req.valid("json");
        const { profile, sessionId } = c.var;
        const result = await changePin(
          db,
          profile.id,
          sessionId,
          pin,
          currentPin,
        );
        if (result.status === "invalid") {
          return c.json(sessionRequired(), 403);
        }
        if (result.status === "wrong_pin" || result.status === "locked") {
          if (result.status === "locked") auth.clearCookie(c);
          await c.var.emit("auth.failed", {
            actorId: profile.id,
            subjectType: "profile",
            subjectId: profile.id,
            data: {
              reason: result.status === "locked" ? "locked" : "pin_change",
            },
          });
          if (result.status === "locked") {
            return c.json(lockedProfile(result.lockedUntil), 423);
          }
          return c.json(
            authError("invalid_pin", "Die aktuelle PIN ist ungültig."),
            403,
          );
        }
        if (result.status === "same_pin") {
          return c.json(
            authError("same_pin", "Bitte eine andere PIN wählen."),
            400,
          );
        }
        return c.json({ profile: result.profile });
      },
    );
}

function skinRoutes(db: AppDatabase) {
  return new Hono<AppEnv>()
    .get("/skins", (c) =>
      c.json({
        selected: c.var.profile.skin,
        unlocked: listUnlockedSkins(db, c.var.profile.id),
      }),
    )
    .put(
      "/skin",
      limitJsonBody,
      zValidator("json", selectSkinSchema, (result, c) => {
        if (!result.success) {
          return c.json(
            authError("invalid_input", "Bitte einen Skin angeben."),
            400,
          );
        }
      }),
      async (c) => {
        const { skin } = c.req.valid("json");
        const { profile } = c.var;
        if (!selectSkin(db, profile.id, skin)) {
          return c.json(
            authError("skin_locked", "Dieser Skin ist nicht freigeschaltet."),
            403,
          );
        }
        await c.var.emit("profile.updated", {
          actorId: profile.id,
          subjectType: "profile",
          subjectId: profile.id,
          data: { field: "skin", skin },
        });
        return c.json({
          selected: skin,
          unlocked: listUnlockedSkins(db, profile.id),
        });
      },
    );
}

function uniqueSlug(db: Pick<AppDatabase, "select">, name: string) {
  const base =
    name
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 48)
      .replace(/^-|-$/g, "") || "profil";
  const existing = db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.slug, base))
    .get();
  return existing ? `${base}-${randomUUID().slice(0, 8)}` : base;
}

async function decodeProfilePhoto(photo: string) {
  const source = Buffer.from(photo, "base64");
  if (source.length > profilePhotoMaxBytes) {
    return undefined;
  }
  try {
    const image = sharp(source, { limitInputPixels: profilePhotoSize ** 2 });
    const metadata = await image.metadata();
    if (
      metadata.format !== "jpeg" ||
      metadata.width !== profilePhotoSize ||
      metadata.height !== profilePhotoSize
    ) {
      return undefined;
    }
    return await image.jpeg().toBuffer();
  } catch {
    return undefined;
  }
}

export function adminAuthRoutes(db: AppDatabase) {
  return new Hono<AppEnv>()
    .use("*", requirePersonalPin, async (c, next) => {
      if (!c.var.profile.isAdmin) {
        return c.json(
          authError(
            "forbidden",
            "Diese Aktion ist der Verwaltung vorbehalten.",
          ),
          403,
        );
      }
      await next();
    })
    .post(
      "/reset",
      limitJsonBody,
      zValidator("json", resetRequestSchema, (result, c) => {
        if (!result.success)
          return c.json(
            authError(
              "invalid_reset",
              "Bereich oder Bestätigungswort ungültig.",
            ),
            400,
          );
      }),
      async (c) => {
        const { area } = c.req.valid("json");
        const backupPath = createBackup(
          db.$client,
          dirname(resolve(db.$client.name)),
        );
        await c.var.emit("admin.reset_requested", {
          actorId: c.var.profile.id,
          subjectType: "reset",
          data: { area, backupPath },
        });
        return c.json({ backupPath });
      },
    )
    .post(
      "/profiles",
      bodyLimit({
        maxSize: Math.ceil(profilePhotoMaxBytes / 3) * 4 + 1024,
        onError: (c) =>
          c.json(
            authError("photo_too_large", "Das Profilfoto ist zu groß."),
            413,
          ),
      }),
      zValidator("json", createProfileSchema, (result, c) => {
        if (!result.success) {
          return c.json(
            authError(
              "invalid_input",
              "Bitte Name, Profilfoto und 4-stellige Start-PIN angeben.",
            ),
            400,
          );
        }
      }),
      async (c) => {
        const { name, pin, photo } = c.req.valid("json");
        const jpeg = await decodeProfilePhoto(photo);
        if (!jpeg) {
          return c.json(
            authError(
              "invalid_photo",
              "Das Profilfoto muss ein JPEG mit 600 × 600 Pixeln sein.",
            ),
            400,
          );
        }
        const pinHash = await hashPin(pin);
        const profile = db.transaction((tx) => {
          const slug = uniqueSlug(tx, name);
          const created = tx
            .insert(profiles)
            .values({
              slug,
              name,
              photo: `/api/auth/photos/${slug}`,
              pinHash,
              pinMustChange: true,
            })
            .returning({ id: profiles.id, ...profileFields })
            .get();
          tx.insert(profilePhotos)
            .values({ profileId: created.id, jpeg })
            .run();
          return created;
        });
        await c.var.emit("profile.created", {
          actorId: c.var.profile.id,
          subjectType: "profile",
          subjectId: profile.id,
        });
        return c.json({ profile }, 201);
      },
    )
    .post(
      "/profiles/:slug/reset-pin",
      limitJsonBody,
      zValidator("json", pinChangeSchema.pick({ pin: true }), (result, c) => {
        if (!result.success) {
          return c.json(
            authError("invalid_input", "Die PIN muss 4 Ziffern haben."),
            400,
          );
        }
      }),
      async (c) => {
        const { pin } = c.req.valid("json");
        const profile = await setStartPin(db, c.req.param("slug"), pin);
        if (!profile) {
          return c.json(
            authError("profile_not_found", "Anmeldeprofil nicht gefunden."),
            404,
          );
        }
        if (profile.id === c.var.profile.id) {
          // The current cookie was invalidated along with the other sessions.
          return c.json({ signedOut: true });
        }
        return c.json({ signedOut: false });
      },
    )
    .post("/profiles/:slug/unlock", limitJsonBody, (c) => {
      const result = db
        .update(profiles)
        .set(clearedLock)
        .where(
          and(
            eq(profiles.slug, c.req.param("slug")),
            eq(profiles.canLogin, true),
          ),
        )
        .run();
      if (!result.changes) {
        return c.json(
          authError("profile_not_found", "Anmeldeprofil nicht gefunden."),
          404,
        );
      }
      return c.body(null, 204);
    });
}
