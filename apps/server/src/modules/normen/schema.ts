import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const groups = sqliteTable("groups", {
  code: integer("code").primaryKey(),
  title: text("title").notNull(),
});

export const normenMeta = sqliteTable("normen_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const series = sqliteTable("series", {
  code: integer("code").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  createdById: integer("created_by_id").references(() => profiles.id, {
    onDelete: "set null",
  }),
  createdByName: text("created_by_name").notNull().default(""),
  createdAt: text("created_at").notNull().default(utcNow),
});

export const norms = sqliteTable(
  "norms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    number: integer("number").notNull(),
    part: integer("part").notNull().default(0),
    seriesCode: integer("series_code")
      .notNull()
      .references(() => series.code),
    title: text("title").notNull(),
    blueprintName: text("blueprint_name").notNull().default(""),
    description: text("description").notNull().default(""),
    tags: text("tags").notNull().default(""),
    createdById: integer("created_by_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdByName: text("created_by_name").notNull().default(""),
    createdAt: text("created_at").notNull().default(utcNow),
    updatedById: integer("updated_by_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    updatedByName: text("updated_by_name").notNull().default(""),
    updatedAt: text("updated_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("norms_number_part_unique").on(table.number, table.part),
    index("norms_series_code_idx").on(table.seriesCode),
  ],
);
