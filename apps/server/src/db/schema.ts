import { randomUUID } from "node:crypto";
import type { EventType } from "@ibso/shared";
import { sql } from "drizzle-orm";
import {
  blob,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const profiles = sqliteTable("profiles", {
  id: integer("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  photo: text("photo").notNull(),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  isFun: integer("is_fun", { mode: "boolean" }).notNull().default(false),
  canLogin: integer("can_login", { mode: "boolean" }).notNull().default(true),
  pinHash: text("pin_hash"),
  pinMustChange: integer("pin_must_change", { mode: "boolean" })
    .notNull()
    .default(false),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  skin: text("skin").notNull().default("standard"),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const profileSkins = sqliteTable(
  "profile_skins",
  {
    profileId: integer("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    skinId: text("skin_id").notNull(),
    unlockedAt: text("unlocked_at").notNull().default(utcNow),
  },
  (table) => [primaryKey({ columns: [table.profileId, table.skinId] })],
);

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey().$defaultFn(randomUUID),
  profileId: integer("profile_id")
    .notNull()
    .references(() => profiles.id),
  createdAt: text("created_at").notNull().default(utcNow),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull().default(utcNow),
  userAgent: text("user_agent"),
});

export const profilePhotos = sqliteTable("profile_photos", {
  profileId: integer("profile_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  jpeg: blob("jpeg", { mode: "buffer" }).notNull(),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey(),
  type: text("type").$type<EventType>().notNull(),
  actorId: integer("actor_id").references(() => profiles.id),
  subjectType: text("subject_type"),
  subjectId: integer("subject_id"),
  data: text("data", { mode: "json" })
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: text("created_at").notNull().default(utcNow),
});

export type StoredEvent = typeof events.$inferSelect;
