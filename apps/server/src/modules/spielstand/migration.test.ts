import { fileURLToPath } from "node:url";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { expect, it } from "vitest";
import { applyMigrations, openDatabase } from "../../db/client.ts";
import { seedProfiles } from "../../db/seed.ts";

it("migriert historische Uploads mit ihren IDs und übernimmt den zuletzt angewendeten Snapshot", () => {
  const { db, sqlite } = openDatabase(":memory:");
  try {
    const migrationsFolder = fileURLToPath(
      new URL("../../db/migrations/", import.meta.url),
    );
    const migrations = readMigrationFiles({ migrationsFolder });
    sqlite.exec(
      "CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)",
    );
    const record = sqlite.prepare(
      "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)",
    );
    for (const migration of migrations.slice(0, 12)) {
      for (const statement of migration.sql) sqlite.exec(statement);
      record.run(migration.hash, migration.folderMillis);
    }
    seedProfiles(db);
    const first = {
      sessionName: "Testfabrik",
      playDurationSeconds: 100,
      saveDateTime: "2026-12-07T00:13:24.542Z",
      phase: "GP_Project_Assembly_Phase_2",
      highestPurchasedTier: 6,
      highestAvailableTier: 6,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    };
    const last = { ...first, saveDateTime: "2026-12-06T00:13:24Z" };
    const insert = sqlite.prepare(
      "INSERT INTO planer_save_uploads (id, uploaded_by, snapshot) VALUES (?, 1, ?)",
    );
    insert.run(4, JSON.stringify(first));
    insert.run(8, JSON.stringify(last));
    sqlite
      .prepare(
        "INSERT INTO game_progress (category, entry_key, game_id, enabled, source, updated_by) VALUES ('phase', 'phase', ?, 1, 'manuell', 1)",
      )
      .run(first.phase);
    const before = sqlite.prepare("SELECT * FROM game_progress").all();

    applyMigrations(db);

    expect(
      sqlite
        .prepare(
          "SELECT id, saved_at, session_name, play_duration_seconds, file_hash, stats FROM spielstand_saves ORDER BY id",
        )
        .all(),
    ).toEqual([
      {
        id: 4,
        saved_at: first.saveDateTime,
        session_name: "Testfabrik",
        play_duration_seconds: 100,
        file_hash: null,
        stats: null,
      },
      {
        id: 8,
        saved_at: "2026-12-06T00:13:24.000Z",
        session_name: "Testfabrik",
        play_duration_seconds: 100,
        file_hash: null,
        stats: null,
      },
    ]);
    expect(
      sqlite
        .prepare(
          "SELECT archive_id, snapshot FROM planer_save_state WHERE id = 1",
        )
        .get(),
    ).toEqual({ archive_id: 8, snapshot: JSON.stringify(last) });
    expect(sqlite.prepare("SELECT * FROM game_progress").all()).toEqual(before);
    expect(
      sqlite
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'planer_save_uploads'",
        )
        .get(),
    ).toBeUndefined();
  } finally {
    sqlite.close();
  }
});
