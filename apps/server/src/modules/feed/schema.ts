import type { FeedReactionType } from "@ibso/shared";
import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "../../db/schema.ts";

const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

export const posts = sqliteTable(
  "posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    authorId: integer("author_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    parentId: integer("parent_id").references((): AnySQLiteColumn => posts.id, {
      onDelete: "cascade",
    }),
    body: text("body").notNull(),
    createdAt: text("created_at").notNull().default(utcNow),
    editedAt: text("edited_at"),
  },
  (table) => [
    index("posts_parent_id_idx").on(table.parentId),
    index("posts_created_at_idx").on(table.createdAt),
    index("posts_author_id_idx").on(table.authorId),
  ],
);

export const reactions = sqliteTable(
  "reactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    profileId: integer("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: text("type").$type<FeedReactionType>().notNull(),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("reactions_post_profile_type_unique").on(
      table.postId,
      table.profileId,
      table.type,
    ),
    index("reactions_post_id_idx").on(table.postId),
  ],
);

export const mentions = sqliteTable(
  "mentions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    profileId: integer("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    createdAt: text("created_at").notNull().default(utcNow),
  },
  (table) => [
    uniqueIndex("mentions_post_profile_unique").on(
      table.postId,
      table.profileId,
    ),
    index("mentions_profile_id_idx").on(table.profileId),
  ],
);

export const feedReadStates = sqliteTable("feed_read_states", {
  profileId: integer("profile_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  lastReadAt: text("last_read_at").notNull().default(utcNow),
});
