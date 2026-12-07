import type { EventType } from "@ibso/shared";
import type { StoredEvent } from "./db/schema.ts";
import { manifest as ping } from "./modules/ping/index.ts";

export interface ServerModule {
  id: string;
  subscriptions: Readonly<
    Partial<Record<EventType, (event: StoredEvent) => void | Promise<void>>>
  >;
}

export const modules: readonly ServerModule[] = [ping];
