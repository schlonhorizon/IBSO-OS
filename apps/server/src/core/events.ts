import type { EventType } from "@ibso/shared";
import type { AppDatabase } from "../db/client.ts";
import { events } from "../db/schema.ts";
import { modules, type ServerModule } from "../modules.ts";
import { resetSkins } from "./skins.ts";

type EventInput = Pick<
  typeof events.$inferInsert,
  "actorId" | "subjectType" | "subjectId" | "data"
>;

export function createEventEmitter(
  db: AppDatabase,
  manifests: readonly ServerModule[] = modules,
) {
  return function emit<T extends EventType>(
    type: T,
    input: EventInput & {
      actorId: T extends "auth.failed" ? number | null : number;
    },
    deliveryData?: Record<string, unknown>,
  ) {
    const storeEvent = () =>
      db
        .insert(events)
        .values({ ...input, type })
        .returning()
        .get();
    if (
      type === "admin.reset_requested" ||
      type === "feed.post_created" ||
      type === "werk.commissioned" ||
      type === "spielstand.save_uploaded" ||
      type === "spielstand.save_deleted"
    ) {
      return db.$client
        .transaction(() => {
          const event = storeEvent();
          const delivery = deliveryData
            ? { ...event, data: { ...event.data, ...deliveryData } }
            : event;
          for (const manifest of manifests) {
            manifest.subscriptions[type]?.(delivery, db);
          }
          if (type === "admin.reset_requested" && event.data.area === "all") {
            resetSkins(db);
          }
          return event;
        })
        .immediate();
    }
    const event = storeEvent();
    return Promise.all(
      manifests.map(async (manifest) =>
        manifest.subscriptions[type]?.(event, db),
      ),
    ).then(() => event);
  };
}
