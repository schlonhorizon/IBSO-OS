import type {
  CoinEntryKind,
  LoginEffectMode,
  PersonalField,
  PersonalValues,
  ShopKind,
} from "@ibso/shared";
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles, sessions } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const ledger = sqliteTable(
  "ledger",
  {
    id: integer("id").primaryKey(),
    profileId: integer("profile_id")
      .notNull()
      .references(() => profiles.id),
    actorId: integer("actor_id")
      .notNull()
      .references(() => profiles.id),
    amount: integer("amount").notNull(),
    kind: text("kind").$type<CoinEntryKind>().notNull(),
    memo: text("memo").notNull(),
    rewardKey: text("reward_key").unique(),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (table) => [
    index("ledger_profile_created_idx").on(table.profileId, table.createdAt),
  ],
);

export const shopItems = sqliteTable("shop_items", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  price: integer("price").notNull(),
  kind: text("kind").$type<ShopKind>().notNull(),
  value: text("value"),
  personal: text("personal", { mode: "json" }).$type<PersonalField[] | null>(),
});

export const inventory = sqliteTable(
  "inventory",
  {
    id: integer("id").primaryKey(),
    profileId: integer("profile_id")
      .notNull()
      .references(() => profiles.id),
    itemId: text("item_id")
      .notNull()
      .references(() => shopItems.id),
    ledgerId: integer("ledger_id")
      .notNull()
      .unique()
      .references(() => ledger.id),
    active: integer("active", { mode: "boolean" }).notNull().default(false),
    text: text("text"),
    personalization: text("personalization", {
      mode: "json",
    }).$type<PersonalValues | null>(),
    expiresAt: text("expires_at"),
    usedAt: text("used_at"),
    loginEffectMode: text("login_effect_mode").$type<LoginEffectMode>(),
    purchasedAt: text("purchased_at").notNull().default(utcNow),
  },
  (table) => [index("inventory_profile_idx").on(table.profileId)],
);

export const loginEffectClaims = sqliteTable("coin_login_effect_claims", {
  sessionId: text("session_id")
    .primaryKey()
    .references(() => sessions.id, { onDelete: "cascade" }),
});

export const visibility = sqliteTable("coin_visibility", {
  profileId: integer("profile_id")
    .primaryKey()
    .references(() => profiles.id),
  lastPulse: integer("last_pulse").notNull(),
  elapsed: integer("elapsed").notNull(),
});

export const accountState = sqliteTable("coin_account_state", {
  profileId: integer("profile_id")
    .primaryKey()
    .references(() => profiles.id),
  lastNoticeLedgerId: integer("last_notice_ledger_id").notNull().default(0),
  loginEffectEnabled: integer("login_effect_enabled", { mode: "boolean" })
    .notNull()
    .default(true),
});
