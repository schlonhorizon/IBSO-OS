import { defaultSkinId } from "@ibso/shared";
import { and, asc, eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client.ts";
import { profileSkins, profiles } from "../db/schema.ts";

type SkinDatabase = Pick<
  AppDatabase,
  "select" | "insert" | "update" | "delete"
>;

/**
 * Schaltet einen Skin für ein Profil frei. Idempotent: Ein bereits
 * freigeschalteter Skin behält seinen ersten Freischaltzeitpunkt.
 * Module (z. B. Coins) rufen diese Funktion auf, der Kern kennt sie nicht.
 */
export function unlockSkin(
  db: SkinDatabase,
  profileId: number,
  skinId: string,
) {
  if (skinId === defaultSkinId) return;
  db.insert(profileSkins)
    .values({ profileId, skinId })
    .onConflictDoNothing()
    .run();
}

/** Freigeschaltete Skins eines Profils; der Standard-Skin ist immer dabei. */
export function listUnlockedSkins(db: SkinDatabase, profileId: number) {
  const unlocked = db
    .select({ skinId: profileSkins.skinId })
    .from(profileSkins)
    .where(eq(profileSkins.profileId, profileId))
    .orderBy(asc(profileSkins.unlockedAt), asc(profileSkins.skinId))
    .all()
    .map(({ skinId }) => skinId);
  return [defaultSkinId, ...unlocked.filter((id) => id !== defaultSkinId)];
}

/** Wählt den Skin, sofern freigeschaltet. Liefert false, wenn gesperrt. */
export function selectSkin(
  db: SkinDatabase,
  profileId: number,
  skinId: string,
) {
  if (skinId !== defaultSkinId) {
    const owned = db
      .select({ skinId: profileSkins.skinId })
      .from(profileSkins)
      .where(
        and(
          eq(profileSkins.profileId, profileId),
          eq(profileSkins.skinId, skinId),
        ),
      )
      .get();
    if (!owned) return false;
  }
  db.update(profiles)
    .set({ skin: skinId })
    .where(eq(profiles.id, profileId))
    .run();
  return true;
}

/** Komplett-Reset: Auswahl zurück auf Standard, Freischaltungen leeren. */
export function resetSkins(db: SkinDatabase) {
  db.delete(profileSkins).run();
  db.update(profiles).set({ skin: defaultSkinId }).run();
}
