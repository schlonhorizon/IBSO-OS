import { and, eq, gt, lte, ne } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles, sessions } from "../../db/schema.ts";
import { clearedLock, hashPin, verifyPin } from "./pins.ts";
import { sessionTimes, toSessionProfile } from "./session.ts";

const maxAttempts = 5;
const lockDuration = 5 * 60 * 1000;

function readProfile(db: Pick<AppDatabase, "select">, slug: string) {
  return db.select().from(profiles).where(eq(profiles.slug, slug)).get();
}

function recordPinFailure(
  tx: Pick<AppDatabase, "update" | "delete">,
  profile: typeof profiles.$inferSelect,
  now: number,
) {
  const failedAttempts = (profile.lockedUntil ? 0 : profile.failedAttempts) + 1;
  const lockedUntil =
    failedAttempts >= maxAttempts
      ? new Date(now + lockDuration).toISOString()
      : null;
  tx.update(profiles)
    .set({ failedAttempts, lockedUntil })
    .where(eq(profiles.id, profile.id))
    .run();
  if (lockedUntil) {
    tx.delete(sessions).where(eq(sessions.profileId, profile.id)).run();
  }
  return lockedUntil;
}

export async function attemptLogin(
  db: AppDatabase,
  slug: string,
  pin: string,
  previousSession: string | false | undefined,
  userAgent: string | undefined,
) {
  const snapshot = readProfile(db, slug);
  const alreadyLocked =
    snapshot?.lockedUntil && Date.parse(snapshot.lockedUntil) > Date.now();
  const valid = !alreadyLocked && (await verifyPin(pin, snapshot?.pinHash));

  // Re-read after scrypt so simultaneous attempts or a PIN reset cannot use stale state.
  return db.transaction(
    (tx) => {
      const now = Date.now();
      const profile = readProfile(tx, slug);
      const actorId = profile?.id ?? null;
      if (!profile?.canLogin || !profile.pinHash) {
        return { status: "invalid", actorId } as const;
      }
      if (profile.lockedUntil && Date.parse(profile.lockedUntil) > now) {
        return {
          status: "locked",
          actorId,
          lockedUntil: profile.lockedUntil,
        } as const;
      }
      if (snapshot?.pinHash !== profile.pinHash || alreadyLocked) {
        return { status: "invalid", actorId } as const;
      }
      if (!valid) {
        const lockedUntil = recordPinFailure(tx, profile, now);
        return lockedUntil
          ? ({ status: "locked", actorId, lockedUntil } as const)
          : ({ status: "invalid", actorId } as const);
      }

      tx.update(profiles)
        .set(clearedLock)
        .where(eq(profiles.id, profile.id))
        .run();
      tx.delete(sessions)
        .where(lte(sessions.expiresAt, new Date(now).toISOString()))
        .run();
      if (previousSession) {
        tx.delete(sessions).where(eq(sessions.id, previousSession)).run();
      }
      const { id } = tx
        .insert(sessions)
        .values({
          profileId: profile.id,
          ...sessionTimes(now),
          userAgent: userAgent?.slice(0, 512),
        })
        .returning({ id: sessions.id })
        .get();
      return {
        status: "success",
        sessionId: id,
        profile: toSessionProfile(profile),
      } as const;
    },
    { behavior: "immediate" },
  );
}

export async function changePin(
  db: AppDatabase,
  profileId: number,
  sessionId: string,
  pin: string,
  currentPin: string | undefined,
) {
  const snapshot = db
    .select()
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .get();
  if (!snapshot?.pinHash) {
    return { status: "invalid" } as const;
  }
  const validCurrentPin =
    snapshot.pinMustChange ||
    (currentPin !== undefined &&
      (await verifyPin(currentPin, snapshot.pinHash)));
  const samePin =
    pin === currentPin ||
    (snapshot.pinMustChange && (await verifyPin(pin, snapshot.pinHash)));
  const pinHash = validCurrentPin && !samePin ? await hashPin(pin) : undefined;

  return db.transaction(
    (tx) => {
      const now = Date.now();
      const active = tx
        .select({ profile: profiles })
        .from(sessions)
        .innerJoin(profiles, eq(profiles.id, sessions.profileId))
        .where(
          and(
            eq(sessions.id, sessionId),
            eq(sessions.profileId, profileId),
            eq(profiles.canLogin, true),
            gt(sessions.expiresAt, new Date(now).toISOString()),
          ),
        )
        .get();
      if (!active) {
        return { status: "invalid" } as const;
      }
      const { profile } = active;
      if (profile.lockedUntil && Date.parse(profile.lockedUntil) > now) {
        tx.delete(sessions).where(eq(sessions.profileId, profileId)).run();
        return { status: "locked", lockedUntil: profile.lockedUntil } as const;
      }
      if (
        profile.pinHash !== snapshot.pinHash ||
        profile.pinMustChange !== snapshot.pinMustChange
      ) {
        return { status: "invalid" } as const;
      }
      if (!validCurrentPin) {
        const lockedUntil = recordPinFailure(tx, profile, now);
        return lockedUntil
          ? ({ status: "locked", lockedUntil } as const)
          : ({ status: "wrong_pin" } as const);
      }
      if (!pinHash) {
        return { status: "same_pin" } as const;
      }

      const updated = tx
        .update(profiles)
        .set({ pinHash, pinMustChange: false, ...clearedLock })
        .where(eq(profiles.id, profileId))
        .returning()
        .get();
      tx.delete(sessions)
        .where(
          and(eq(sessions.profileId, profileId), ne(sessions.id, sessionId)),
        )
        .run();
      return { status: "success", profile: toSessionProfile(updated) } as const;
    },
    { behavior: "immediate" },
  );
}
