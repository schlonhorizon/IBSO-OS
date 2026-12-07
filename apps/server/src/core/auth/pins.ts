import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { rudolfSlug } from "@ibso/shared";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles, sessions } from "../../db/schema.ts";

const deriveKey = promisify(scrypt);
const keyLength = 64;
const dummyHash = `${randomBytes(16).toString("hex")}:${randomBytes(keyLength).toString("hex")}`;

export async function hashPin(pin: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await deriveKey(pin, salt, keyLength)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPin(pin: string, hash: string | null | undefined) {
  const [salt, digest] = (hash ?? dummyHash).split(":");
  const expected = Buffer.from(digest, "hex");
  const key = (await deriveKey(pin, salt, keyLength)) as Buffer;
  return (
    expected.length === key.length &&
    timingSafeEqual(expected, key) &&
    Boolean(hash)
  );
}

export const clearedLock = { failedAttempts: 0, lockedUntil: null };

export async function setStartPin(db: AppDatabase, slug: string, pin: string) {
  const pinHash = await hashPin(pin);
  return db.transaction((tx) => {
    const profile = tx
      .update(profiles)
      .set({ pinHash, pinMustChange: slug !== rudolfSlug, ...clearedLock })
      .where(and(eq(profiles.slug, slug), eq(profiles.canLogin, true)))
      .returning({ id: profiles.id, pinMustChange: profiles.pinMustChange })
      .get();
    if (profile) {
      tx.delete(sessions).where(eq(sessions.profileId, profile.id)).run();
    }
    return profile;
  });
}
