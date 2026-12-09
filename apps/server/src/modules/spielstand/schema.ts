import type { SaveSnapshot, SaveStats } from "@ibso/shared/savegame";
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

export const saves = sqliteTable(
  "spielstand_saves",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => profiles.id),
    uploadedAt: text("uploaded_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    savedAt: text("saved_at").notNull(),
    sessionName: text("session_name").notNull(),
    playDurationSeconds: integer("play_duration_seconds").notNull(),
    fileName: text("file_name").notNull(),
    fileHash: text("file_hash"),
    snapshot: text("snapshot", { mode: "json" })
      .$type<SaveSnapshot>()
      .notNull(),
    stats: text("stats", { mode: "json" }).$type<SaveStats>(),
  },
  (table) => [
    uniqueIndex("spielstand_saves_hash_unique").on(table.fileHash),
    index("spielstand_saves_saved_at").on(table.savedAt),
  ],
);

export const players = sqliteTable(
  "spielstand_players",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** SHA-256 des Spielerkontos aus dem Spielstand, nie die Klartext-ID. */
    accountKey: text("account_key").notNull(),
    profileId: integer("profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    /** Zuletzt gesehener Spielname; nur Anzeige, nie Schlüssel der Zuordnung. */
    displayName: text("display_name").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
  },
  (table) => [
    uniqueIndex("spielstand_players_account_key_unique").on(table.accountKey),
    uniqueIndex("spielstand_players_profile_unique").on(table.profileId),
  ],
);
