import type { SaveUpload } from "@ibso/shared/savegame";
import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { saves } from "./schema.ts";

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
  return db
    .select({ ...headers, snapshot: saves.snapshot, stats: saves.stats })
    .from(saves)
    .innerJoin(profiles, eq(saves.uploadedBy, profiles.id))
    .where(eq(saves.id, id))
    .get();
}

export function deleteSave(db: AppDatabase, id: number) {
  return db
    .delete(saves)
    .where(eq(saves.id, id))
    .returning({ id: saves.id })
    .get();
}
