import type { SaveUpload } from "@ibso/shared/savegame";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { players, saves } from "./schema.ts";

const headers = {
  id: saves.id,
  uploadedAt: saves.uploadedAt,
  uploaderName: profiles.name,
  savedAt: saves.savedAt,
  sessionName: saves.sessionName,
  playDurationSeconds: saves.playDurationSeconds,
  fileName: saves.fileName,
  fileHash: saves.fileHash,
};

export function archiveSave(
  db: AppDatabase,
  upload: SaveUpload,
  uploadedBy: number,
) {
  const { snapshot } = upload;
  const saved = db
    .insert(saves)
    .values({
      ...upload,
      uploadedBy,
      savedAt: new Date(snapshot.saveDateTime).toISOString(),
      sessionName: snapshot.sessionName,
      playDurationSeconds: snapshot.playDurationSeconds,
    })
    .onConflictDoNothing({ target: saves.fileHash })
    .returning({
      id: saves.id,
      uploadedAt: saves.uploadedAt,
    })
    .get();
  if (saved) return { status: "saved" as const, ...saved };
  const existing = db
    .select({ id: saves.id })
    .from(saves)
    .where(eq(saves.fileHash, upload.fileHash))
    .get();
  if (!existing) throw new Error("Archivierter Spielstand fehlt.");
  return { status: "duplicate" as const, id: existing.id };
}

export function listSaves(db: AppDatabase) {
  return db
    .select(headers)
    .from(saves)
    .innerJoin(profiles, eq(saves.uploadedBy, profiles.id))
    .orderBy(desc(saves.savedAt), desc(saves.id))
    .all();
}

export function readSave(db: AppDatabase, id: number) {
  const save = db
    .select({ ...headers, snapshot: saves.snapshot, stats: saves.stats })
    .from(saves)
    .innerJoin(profiles, eq(saves.uploadedBy, profiles.id))
    .where(eq(saves.id, id))
    .get();
  if (!save) return undefined;
  // Der Hash verlässt den Server nicht: Spieler werden über die Zeilennummer
  // der Spielertabelle angesprochen, `assignments` läuft parallel zu `stats.players`.
  const known = new Map(
    db
      .select({
        accountKey: players.accountKey,
        playerId: players.id,
        ...profileColumns,
      })
      .from(players)
      .leftJoin(profiles, eq(players.profileId, profiles.id))
      .all()
      .map((row) => [row.accountKey, row]),
  );
  const stats = save.stats && {
    ...save.stats,
    players: save.stats.players.map((player) => ({
      ...player,
      accountKey: null as string | null,
    })),
  };
  const assignments = (save.stats?.players ?? []).map((player) => {
    const row = player.accountKey ? known.get(player.accountKey) : undefined;
    return row
      ? { playerId: row.playerId, profile: toProfileRef(row) }
      : { playerId: null, profile: null };
  });
  return { ...save, stats, assignments };
}

const profileColumns = {
  profileSlug: profiles.slug,
  profileName: profiles.name,
  profilePhoto: profiles.photo,
};

function toProfileRef(row: {
  profileSlug: string | null;
  profileName: string | null;
  profilePhoto: string | null;
}) {
  return row.profileSlug && row.profileName && row.profilePhoto
    ? {
        slug: row.profileSlug,
        name: row.profileName,
        photo: row.profilePhoto,
      }
    : null;
}

/** Legt unbekannte Konten an und aktualisiert Namen; eine vorhandene Zuordnung bleibt. */
export function registerPlayers(db: AppDatabase, upload: SaveUpload) {
  const lastSeenAt = new Date(upload.snapshot.saveDateTime).toISOString();
  for (const player of upload.stats.players) {
    if (!player.accountKey) continue;
    db.insert(players)
      .values({
        accountKey: player.accountKey,
        displayName: player.name,
        lastSeenAt,
      })
      .onConflictDoUpdate({
        target: players.accountKey,
        set: { displayName: player.name, lastSeenAt },
        // Ein älterer Stand überschreibt den zuletzt gesehenen Namen nicht.
        setWhere: sql`${players.lastSeenAt} <= ${lastSeenAt}`,
      })
      .run();
  }
}

export function listPlayers(db: AppDatabase, withKeyHint: boolean) {
  return db
    .select({
      id: players.id,
      displayName: players.displayName,
      lastSeenAt: players.lastSeenAt,
      accountKey: players.accountKey,
      ...profileColumns,
    })
    .from(players)
    .leftJoin(profiles, eq(players.profileId, profiles.id))
    .orderBy(asc(players.displayName), asc(players.id))
    .all()
    .map((row) => ({
      id: row.id,
      displayName: row.displayName,
      lastSeenAt: row.lastSeenAt,
      profile: toProfileRef(row),
      ...(withKeyHint ? { keyHint: row.accountKey.slice(0, 6) } : {}),
    }));
}

export type AssignResult =
  | { status: "ok" }
  | { status: "player_not_found" | "profile_not_found" | "profile_taken" };

export function assignProfile(
  db: AppDatabase,
  playerId: number,
  profileSlug: string,
): AssignResult {
  const player = db
    .select({ id: players.id })
    .from(players)
    .where(eq(players.id, playerId))
    .get();
  if (!player) return { status: "player_not_found" };
  const profile = db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.slug, profileSlug))
    .get();
  if (!profile) return { status: "profile_not_found" };
  const taken = db
    .select({ id: players.id })
    .from(players)
    .where(and(eq(players.profileId, profile.id), ne(players.id, playerId)))
    .get();
  if (taken) return { status: "profile_taken" };
  db.update(players)
    .set({ profileId: profile.id })
    .where(eq(players.id, playerId))
    .run();
  return { status: "ok" };
}

export function clearProfile(db: AppDatabase, playerId: number) {
  return db
    .update(players)
    .set({ profileId: null })
    .where(eq(players.id, playerId))
    .returning({ id: players.id })
    .get();
}

export function deleteSave(db: AppDatabase, id: number) {
  return db
    .delete(saves)
    .where(eq(saves.id, id))
    .returning({ id: saves.id })
    .get();
}
