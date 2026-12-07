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
  return async function emit(type: EventType, input: EventInput) {
    const event = db
      .insert(events)
      .values({ ...input, type })
      .returning()
      .get();
    await Promise.all(
      manifests.map(async (manifest) => manifest.subscriptions[type]?.(event)),
    );
    return event;
  };
}
