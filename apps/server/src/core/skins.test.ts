import { randomInt, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase } from "../../test/database.ts";
import { events, profileSkins, profiles } from "../db/schema.ts";
import { seedProfiles } from "../db/seed.ts";
import { createApp } from "./app.ts";
import { setStartPin } from "./auth/pins.ts";
import { listUnlockedSkins, resetSkins, unlockSkin } from "./skins.ts";

// Nur in Tests existierender Skin.
const testSkin = "pruefstand";

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
const pin = randomInt(10000).toString().padStart(4, "0");
const personalPin = ((Number(pin) + 1) % 10000).toString().padStart(4, "0");

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
  app = createApp({ db: database.db, sessionSecret: randomUUID() });
});
afterEach(() => database.sqlite.close());

function request(
  method: string,
  path: string,
  body?: unknown,
  cookie?: string,
) {
  return app.request(`/api/auth${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function session(slug: string) {
  await setStartPin(database.db, slug, pin);
  const login = await request("POST", "/login", { slug, pin });
  const cookie = login.headers.get("set-cookie")?.split(";")[0] ?? "";
  await request("POST", "/pin", { pin: personalPin }, cookie);
  return cookie;
}

function profileId(slug: string) {
  const row = database.db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.slug, slug))
    .get();
  if (!row) throw new Error(slug);
  return row.id;
}

it("verlangt für beide Skin-Routen eine Anmeldung", async () => {
  expect((await request("GET", "/skins")).status).toBe(403);
  expect((await request("PUT", "/skin", { skin: "standard" })).status).toBe(
    403,
  );
});

it("liest eigene Skins: Standard ist immer freigeschaltet", async () => {
  const cookie = await session("tom");
  const response = await request("GET", "/skins", undefined, cookie);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    selected: "standard",
    unlocked: ["standard"],
  });
});

it("lehnt einen nicht freigeschalteten Skin ab und ändert nichts", async () => {
  const cookie = await session("tom");
  const response = await request("PUT", "/skin", { skin: testSkin }, cookie);
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({
    error: { code: "skin_locked" },
  });
  expect(
    database.db
      .select({ skin: profiles.skin })
      .from(profiles)
      .where(eq(profiles.slug, "tom"))
      .get(),
  ).toEqual({ skin: "standard" });
  expect((await request("PUT", "/skin", {}, cookie)).status).toBe(400);
});

it("wählt den eigenen Skin ohne Feed-Aktivität und protokolliert profile.skin_changed", async () => {
  const cookie = await session("tom");
  const other = profileId("grill");
  unlockSkin(database.db, profileId("tom"), testSkin);
  unlockSkin(database.db, other, testSkin);
  const feedActivity = () =>
    app.request("/api/feed/activity", {
      headers: { cookie },
    });
  const before = await feedActivity();
  expect(before.status).toBe(200);
  const activity = await before.json();

  const response = await request("PUT", "/skin", { skin: testSkin }, cookie);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    selected: testSkin,
    unlocked: ["standard", testSkin],
  });

  const list = await request("GET", "/profiles");
  const profilesList = (await list.json()).profiles as {
    slug: string;
    skin: string;
  }[];
  expect(profilesList.find((p) => p.slug === "tom")?.skin).toBe(testSkin);
  expect(profilesList.find((p) => p.slug === "grill")?.skin).toBe("standard");
  expect(JSON.stringify(profilesList)).not.toContain("unlocked");
  const after = await feedActivity();
  expect(after.status).toBe(200);
  expect(await after.json()).toEqual(activity);

  expect(
    database.db
      .select()
      .from(events)
      .where(eq(events.type, "profile.skin_changed"))
      .all()
      .map(({ actorId, subjectId, data }) => ({ actorId, subjectId, data })),
  ).toEqual([
    {
      actorId: profileId("tom"),
      subjectId: profileId("tom"),
      data: { skin: testSkin },
    },
  ]);

  // Es gibt keine Route, die ein fremdes Profil adressiert; der Körper wirkt nur auf das eigene.
  const foreign = await request(
    "PUT",
    "/skin",
    { skin: testSkin, slug: "grill" },
    cookie,
  );
  expect(foreign.status).toBe(200);
  expect(
    database.db
      .select({ skin: profiles.skin })
      .from(profiles)
      .where(eq(profiles.id, other))
      .get(),
  ).toEqual({ skin: "standard" });
  const other2 = await session("grill");
  expect(
    await (await request("GET", "/skins", undefined, other2)).json(),
  ).toMatchObject({ selected: "standard" });
});

it("verlangt für die Sperre der PIN weiterhin unveränderte Zähler beim Skinwechsel", async () => {
  const cookie = await session("tom");
  unlockSkin(database.db, profileId("tom"), testSkin);
  await request("PUT", "/skin", { skin: testSkin }, cookie);
  expect(
    database.db
      .select({ f: profiles.failedAttempts, l: profiles.lockedUntil })
      .from(profiles)
      .where(eq(profiles.slug, "tom"))
      .get(),
  ).toEqual({ f: 0, l: null });
});

it("unlockSkin ist idempotent und behält den ersten Zeitpunkt", () => {
  const id = profileId("tom");
  unlockSkin(database.db, id, testSkin);
  const first = database.db.select().from(profileSkins).all();
  unlockSkin(database.db, id, testSkin);
  unlockSkin(database.db, id, "standard");
  expect(database.db.select().from(profileSkins).all()).toEqual(first);
  expect(first).toHaveLength(1);
  expect(listUnlockedSkins(database.db, id)).toEqual(["standard", testSkin]);
});

it("resetSkins setzt Auswahl und Freischaltungen zurück", () => {
  const id = profileId("tom");
  unlockSkin(database.db, id, testSkin);
  database.db.update(profiles).set({ skin: testSkin }).run();
  resetSkins(database.db);
  expect(database.db.select().from(profileSkins).all()).toEqual([]);
  expect(
    database.db
      .select({ skin: profiles.skin })
      .from(profiles)
      .all()
      .every(({ skin }) => skin === "standard"),
  ).toBe(true);
});
