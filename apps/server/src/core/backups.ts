import { randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import type { Database } from "better-sqlite3";

const dayMs = 24 * 60 * 60 * 1000;
const retentionMs = 14 * dayMs;

/** Kopiert `media/` neben die Datenbanksicherung; ohne Bilderordner entfällt die Kopie. */
function backupMedia(dataDir: string, target: string) {
  const source = join(dataDir, "media");
  if (!existsSync(source)) return;
  const temporary = `${target}.tmp`;
  try {
    cpSync(source, temporary, { recursive: true });
    renameSync(temporary, target);
  } finally {
    rmSync(temporary, { force: true, recursive: true });
  }
}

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
  backupMedia(dataDir, `${filename.slice(0, -".db".length)}.media`);

  const cutoff = Date.now() - retentionMs;
  for (const entry of readdirSync(backupDir, { withFileTypes: true })) {
    if (
      (entry.isFile() &&
        /^ibso-\d{4}-\d{2}-\d{2}.*\.db(?:\.tmp)?$/.test(entry.name)) ||
      (entry.isDirectory() &&
        /^ibso-\d{4}-\d{2}-\d{2}.*\.media(?:\.tmp)?$/.test(entry.name))
    ) {
      const path = join(backupDir, entry.name);
      const stats = statSync(path, { throwIfNoEntry: false });
      if (stats && stats.mtimeMs < cutoff) {
        rmSync(path, { force: true, recursive: true });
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
