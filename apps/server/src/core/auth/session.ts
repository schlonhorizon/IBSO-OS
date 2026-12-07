import type { SessionProfile } from "@ibso/shared";
import { and, eq, gt } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { AppDatabase } from "../../db/client.ts";
import { profiles, sessions } from "../../db/schema.ts";
import type { AppEnv } from "../app.ts";

const cookieName = "ibso_session";
const sessionMaxAge = 30 * 24 * 60 * 60;
const renewalInterval = 60 * 60 * 1000;
const cookieOptions = {
  path: "/",
  httpOnly: true,
  secure: true,
  sameSite: "Lax",
} as const;

export const authError = (code: string, message: string) => ({
  error: { code, message },
});

export const unauthorized = () =>
  authError("unauthorized", "Anmeldung erforderlich.");

export const profileFields = {
  slug: profiles.slug,
  name: profiles.name,
  photo: profiles.photo,
};

export function toSessionProfile(
  profile: typeof profiles.$inferSelect,
): SessionProfile {
  const { id, slug, name, photo, isAdmin, pinMustChange } = profile;
  return { id, slug, name, photo, isAdmin, pinMustChange };
}

export function sessionTimes(now: number) {
  return {
    lastSeenAt: new Date(now).toISOString(),
    expiresAt: new Date(now + sessionMaxAge * 1000).toISOString(),
  };
}

export function createSessionAuth(db: AppDatabase, secret: string) {
  function issueCookie(c: Context<AppEnv>, id: string) {
    return setSignedCookie(c, cookieName, id, secret, {
      ...cookieOptions,
      maxAge: sessionMaxAge,
    });
  }

  function clearCookie(c: Context<AppEnv>) {
    deleteCookie(c, cookieName, cookieOptions);
  }

  function readCookie(c: Context<AppEnv>) {
    return getSignedCookie(c, secret, cookieName);
  }

  const requireSession = createMiddleware<AppEnv>(async (c, next) => {
    const id = await readCookie(c);
    const now = Date.now();
    const session = id
      ? db
          .select({ profile: profiles, seen: sessions.lastSeenAt })
          .from(sessions)
          .innerJoin(profiles, eq(profiles.id, sessions.profileId))
          .where(
            and(
              eq(sessions.id, id),
              eq(profiles.canLogin, true),
              gt(sessions.expiresAt, new Date(now).toISOString()),
            ),
          )
          .get()
      : undefined;

    if (!id || !session) {
      return c.json(unauthorized(), 401);
    }

    c.set("sessionId", id);
    c.set("profile", toSessionProfile(session.profile));
    await next();

    // Keep frequent background pings from writing to SQLite and resending cookies.
    // Let handlers that sign out or replace the session set their own cookie.
    if (
      now - Date.parse(session.seen) >= renewalInterval &&
      !c.res.headers.has("set-cookie")
    ) {
      const renewed = db
        .update(sessions)
        .set(sessionTimes(now))
        .where(and(eq(sessions.id, id), eq(sessions.lastSeenAt, session.seen)))
        .run();
      if (renewed.changes) await issueCookie(c, id);
    }
  });

  return { requireSession, issueCookie, clearCookie, readCookie };
}

export const requirePersonalPin = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.profile.pinMustChange) {
    return c.json(
      authError(
        "pin_change_required",
        "Bitte zuerst eine eigene PIN festlegen.",
      ),
      403,
    );
  }
  await next();
});
