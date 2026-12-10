import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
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
    powerConsumptionMw: real("power_consumption_mw").notNull().default(0),
    powerGenerationMw: real("power_generation_mw").notNull().default(0),
    /** `simple` (Rezept von Hand) oder `plan` (Detailplanung aus dem Planer). */
    recipeMode: text("recipe_mode").notNull().default("simple"),
    /** Id des Plans im Planer, bewusst ohne Fremdschlüssel (anderes Modul). */
    planId: integer("plan_id"),
    planTitle: text("plan_title"),
    /** Gespeicherte Stufenübersicht der Planung als JSON. */
    planSummary: text("plan_summary", { mode: "json" }),
    planSyncedAt: text("plan_synced_at"),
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

/** Rohstoff-Eingänge und Ausgänge (inkl. Nebenprodukte) eines Werks. */
export const werkPositions = sqliteTable(
  "werk_positions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    werkId: integer("werk_id")
      .notNull()
      .references(() => werke.id, { onDelete: "cascade" }),
    /** `input` (Rohstoff) oder `output`. */
    kind: text("kind").notNull(),
    /** Schlüssel in den Spieldaten (`gameData.items`). */
    product: text("product").notNull(),
    ratePerMin: real("rate_per_min").notNull(),
    byproduct: integer("byproduct", { mode: "boolean" })
      .notNull()
      .default(false),
    /** Eigenbedarf pro Minute, nur bei Ausgängen. */
    reservePerMin: real("reserve_per_min").notNull().default(0),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("werk_positions_unique_idx").on(
      table.werkId,
      table.kind,
      table.product,
    ),
  ],
);

/** Lieferung von einem Werk an ein anderes, beim Empfänger angelegt. */
export const werkDeliveries = sqliteTable(
  "werk_deliveries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    fromWerkId: integer("from_werk_id")
      .notNull()
      .references(() => werke.id, { onDelete: "cascade" }),
    toWerkId: integer("to_werk_id")
      .notNull()
      .references(() => werke.id, { onDelete: "cascade" }),
    product: text("product").notNull(),
    ratePerMin: real("rate_per_min").notNull(),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("werk_deliveries_unique_idx").on(
      table.fromWerkId,
      table.toWerkId,
      table.product,
    ),
    index("werk_deliveries_to_idx").on(table.toWerkId),
    check(
      "werk_deliveries_no_self_check",
      sql`${table.fromWerkId} <> ${table.toWerkId}`,
    ),
  ],
);
