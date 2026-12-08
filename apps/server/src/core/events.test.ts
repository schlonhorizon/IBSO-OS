import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestDatabase } from "../../test/database.ts";
import { events, profiles, type StoredEvent } from "../db/schema.ts";
import { createEventEmitter } from "./events.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  database.sqlite.close();
});

it("speichert das Ereignis, bevor es passende Abonnenten aufruft", async () => {
  const { db } = database;
  const actor = db
    .insert(profiles)
    .values({ slug: "tom", name: "Tom", photo: "/team/tom.jpg" })
    .returning()
    .get();
  const firstSubscriber = vi.fn((event: StoredEvent) => {
    expect(db.select().from(events).all()).toEqual([event]);
  });
  const secondSubscriber = vi.fn(async () => {});
  const otherSubscriber = vi.fn();
  const emit = createEventEmitter(db, [
    { id: "first", subscriptions: { "norm.created": firstSubscriber } },
    {
      id: "second",
      subscriptions: {
        "norm.created": secondSubscriber,
        "profile.updated": otherSubscriber,
      },
    },
  ]);

  const event = await emit("norm.created", {
    actorId: actor.id,
    subjectType: "norm",
    subjectId: 42,
    data: { title: "Prüfnorm" },
  });

  expect(db.select().from(events).all()).toEqual([event]);
  expect(event).toMatchObject({
    type: "norm.created",
    actorId: actor.id,
    subjectType: "norm",
    subjectId: 42,
    data: { title: "Prüfnorm" },
  });
  expect(new Date(event.createdAt).toISOString()).toBe(event.createdAt);
  expect(firstSubscriber).toHaveBeenCalledExactlyOnceWith(event, db);
  expect(secondSubscriber).toHaveBeenCalledExactlyOnceWith(event, db);
  expect(otherSubscriber).not.toHaveBeenCalled();
});
