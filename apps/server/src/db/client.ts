import { mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { createBackup } from "../core/backups.ts";
import { modules } from "../modules.ts";
import * as schema from "./schema.ts";
import { seedProfiles } from "./seed.ts";

const migrationsFolder = fileURLToPath(
  new URL("../../src/db/migrations/", import.meta.url),
);

export function openDatabase(filename: string) {
  const sqlite = new Database(filename);
  try {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
    return { sqlite, db: drizzle(sqlite, { schema }) };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

export type AppDatabase = ReturnType<typeof openDatabase>["db"];

export function databaseDirectory(isDevelopment: boolean) {
  return (
    process.env.DATA_DIR ??
    (isDevelopment
      ? fileURLToPath(new URL("../../data/", import.meta.url))
      : "/data")
  );
}

export function applyMigrations(db: AppDatabase) {
  migrate(db, { migrationsFolder });
}

export function initializeDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true });
  const filename = join(dataDir, "ibso.db");
  const existing = statSync(filename, { throwIfNoEntry: false });
  const database = openDatabase(filename);

  try {
    if (existing) {
      createBackup(database.sqlite, dataDir);
    }
    applyMigrations(database.db);
    seedProfiles(database.db);
    for (const mod of modules) {
      mod.seed?.(database.db);
    }
    return database;
  } catch (error) {
    database.sqlite.close();
    throw error;
  }
}
