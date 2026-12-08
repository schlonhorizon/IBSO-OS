import type { EventType } from "@ibso/shared";
import type { AppDatabase } from "../db/client.ts";
import { events } from "../db/schema.ts";
import { modules, type ServerModule } from "../modules.ts";

type EventInput = Pick<
  typeof events.$inferInsert,
  "actorId" | "subjectType" | "subjectId" | "data"
>;

export function createEventEmitter(
  db: AppDatabase,
  manifests: readonly ServerModule[] = modules,
) {
  return async function emit<T extends EventType>(
    type: T,
    input: EventInput & {
      actorId: T extends "auth.failed" ? number | null : number;
    },
  ) {
    const storeEvent = () =>
      db
        .insert(events)
        .values({ ...input, type })
        .returning()
        .get();
    if (type === "admin.reset_requested") {
      return db.$client
        .transaction(() => {
          const event = storeEvent();
          for (const manifest of manifests) {
            manifest.subscriptions["admin.reset_requested"]?.(event, db);
          }
          return event;
        })
        .immediate();
    }
    const event = storeEvent();
    await Promise.all(
      manifests.map(async (manifest) =>
        manifest.subscriptions[type]?.(event, db),
      ),
    );
    return event;
  };
}
