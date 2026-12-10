import type { EventType } from "@ibso/shared";
import type { AppDatabase } from "./db/client.ts";
import type { StoredEvent } from "./db/schema.ts";
import { manifest as coins } from "./modules/coins/index.ts";
import { manifest as feed } from "./modules/feed/index.ts";
import { manifest as normen } from "./modules/normen/index.ts";
import { manifest as ping } from "./modules/ping/index.ts";
import { manifest as planer } from "./modules/planer/index.ts";
import { manifest as spielstand } from "./modules/spielstand/index.ts";
import { manifest as team } from "./modules/team/index.ts";
import { manifest as werke } from "./modules/werke/index.ts";

export interface ServerModule {
  id: string;
  subscriptions: Readonly<
    Partial<
      Record<
        Exclude<
          EventType,
          | "admin.reset_requested"
          | "feed.post_created"
          | "spielstand.save_uploaded"
          | "spielstand.save_deleted"
        >,
        (event: StoredEvent, db: AppDatabase) => void | Promise<void>
      >
    > & {
      "spielstand.save_uploaded"?: (
        event: StoredEvent,
        db: AppDatabase,
      ) => undefined;
      "spielstand.save_deleted"?: (
        event: StoredEvent,
        db: AppDatabase,
      ) => undefined;
      "feed.post_created"?: (event: StoredEvent, db: AppDatabase) => undefined;
      // Reset handlers must finish inside the synchronous SQLite transaction.
      "admin.reset_requested"?: (
        event: StoredEvent,
        db: AppDatabase,
      ) => undefined;
    }
  >;
  seed?: (db: AppDatabase) => void;
}

export const modules: readonly ServerModule[] = [
  ping,
  normen,
  team,
  feed,
  coins,
  planer,
  spielstand,
  werke,
];
