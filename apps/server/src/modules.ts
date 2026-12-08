import type { EventType } from "@ibso/shared";
import type { AppDatabase } from "./db/client.ts";
import type { StoredEvent } from "./db/schema.ts";
import { manifest as coins } from "./modules/coins/index.ts";
import { manifest as feed } from "./modules/feed/index.ts";
import { manifest as normen } from "./modules/normen/index.ts";
import { manifest as ping } from "./modules/ping/index.ts";
import { manifest as team } from "./modules/team/index.ts";

export interface ServerModule {
  id: string;
  subscriptions: Readonly<
    Partial<
      Record<
        EventType,
        (event: StoredEvent, db: AppDatabase) => void | Promise<void>
      >
    >
  >;
  seed?: (db: AppDatabase) => void;
}

export const modules: readonly ServerModule[] = [
  ping,
  normen,
  team,
  feed,
  coins,
];
