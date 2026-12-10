import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const werke = sqliteTable(
  "werke",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("geplant"),
    responsibleId: integer("responsible_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    /** Generierter Dateiname im Medienordner, nie vom Nutzer vorgegeben. */
    imageFile: text("image_file"),
    imageType: text("image_type"),
    createdBy: integer("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: text("created_at").notNull().default(utcNow),
    updatedAt: text("updated_at").notNull().default(utcNow),
    archivedAt: text("archived_at"),
  },
  (table) => [
    index("werke_status_idx").on(table.status),
    index("werke_archived_idx").on(table.archivedAt),
  ],
);
