import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";

const dayMs = 24 * 60 * 60 * 1000;
const retentionMs = 14 * dayMs;

export function createBackup(sqlite: Database, dataDir: string) {
  const backupDir = join(dataDir, "backups");
  mkdirSync(backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const filename = join(backupDir, `ibso-${timestamp}-${randomUUID()}.db`);
  const temporary = `${filename}.tmp`;

  try {
    sqlite.prepare("VACUUM INTO ?").run(temporary);
    renameSync(temporary, filename);
  } finally {
    rmSync(temporary, { force: true });
  }

  const cutoff = Date.now() - retentionMs;
  for (const entry of readdirSync(backupDir, { withFileTypes: true })) {
    if (
      entry.isFile() &&
      /^ibso-\d{4}-\d{2}-\d{2}.*\.db(?:\.tmp)?$/.test(entry.name)
    ) {
      const path = join(backupDir, entry.name);
      const stats = statSync(path, { throwIfNoEntry: false });
      if (stats && stats.mtimeMs < cutoff) {
        rmSync(path, { force: true });
      }
    }
  }

  return filename;
}

export function scheduleDailyBackups(sqlite: Database, dataDir: string) {
  return setInterval(() => {
    try {
      createBackup(sqlite, dataDir);
    } catch (error) {
      console.error(
        "Die tägliche Datenbanksicherung ist fehlgeschlagen.",
        error,
      );
    }
  }, dayMs).unref();
}
