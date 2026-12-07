import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const profileDetails = sqliteTable("profile_details", {
  profileId: integer("profile_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  personnelNumber: text("personnel_number").notNull().unique(),
  title: text("title").notNull().default(""),
  specialty: text("specialty").notNull().default(""),
  favoritePart: text("favorite_part").notNull().default(""),
  motto: text("motto").notNull().default(""),
  bio: text("bio").notNull().default(""),
  payGrade: text("pay_grade").notNull().default(""),
  clearanceLevel: integer("clearance_level").notNull().default(1),
  favoriteResource: text("favorite_resource").notNull().default(""),
  status: text("status").notNull().default("im Dienst"),
  updatedAt: text("updated_at").notNull().default(utcNow),
});
