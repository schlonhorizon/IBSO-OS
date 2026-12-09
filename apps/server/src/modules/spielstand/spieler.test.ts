import { randomInt, randomUUID } from "node:crypto";
import type { SaveUpload } from "@ibso/shared/savegame";
import { hc } from "hono/client";
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { type AppType, createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { players } from "./schema.ts";

const pin = randomInt(10000).toString().padStart(4, "0");
const keyA = "a1b2c3".padEnd(64, "0");
const keyB = "d4e5f6".padEnd(64, "0");

function save(
  fileHash: string,
  saveDateTime: string,
  names: Array<[string, string | null]>,
): SaveUpload {
  return {
    fileName: "Test.sav",
    fileHash,
    snapshot: {
      sessionName: "Testfabrik",
      playDurationSeconds: 100,
      saveDateTime,
      phase: "GP_Project_Assembly_Phase_2",
      highestPurchasedTier: 6,
      highestAvailableTier: 6,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    },
    stats: {
      sinkPoints: [],
      sinkLevels: [],
      machines: {},
      machineRecipes: {},
      powerCircuits: 0,
      powerConsumers: 0,
      dynamicPowerProducers: 0,
      generators: {},
      vehicles: {},
      buildings: {},
      unassignedBuildings: {},
      built: {},
      dismantled: {},
      crafted: {},
      pickedUp: {},
      kills: {},
      nutsConsumed: 0,
      lootedDropPods: 0,
      dropPodsWithLootFlag: 0,
      pendingHardDrives: 0,
      destroyedPickups: 0,
      resourceDeposits: 0,
      emptiedDeposits: 0,
      visitedAreas: [],
      discoveredItems: [],
      researchTrees: [],
      players: names.map(([name, accountKey]) => ({
        name,
        accountKey,
        buildings: {},
        buildingTotal: 0,
        visitedAreas: [],
        adaMessages: [],
        favoriteSchematics: [],
        built: {},
        dismantled: {},
        ownedVehicles: {},
        machineRecipes: {},
        crafted: {},
        pickedUp: {},
      })),
      leaderboard: [],
    },
  };
}

let pinHash: string;
let database: ReturnType<typeof createTestDatabase>;
let app: AppType;

beforeAll(async () => {
  pinHash = await hashPin(pin);
});

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
  database.db.update(profiles).set({ pinHash }).run();
  app = createApp({ db: database.db, sessionSecret: randomUUID() });
});

afterEach(() => database.sqlite.close());

async function login(slug: string) {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return hc<AppType>("http://localhost", {
    fetch: (url: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("Cookie", cookie);
      return app.request(url, { ...init, headers });
    },
  }).api.spielstand;
}

async function seedTwoPlayers() {
  const member = await login("tom");
  const first = await member.saves.$post({
    json: save("1".repeat(64), "2026-12-07T00:00:00.000Z", [
      ["lost10", keyA],
      ["Horizon", keyB],
      ["Gast", null],
    ]),
  });
  expect(first.status).toBe(201);
  return member;
}

it("registriert Spieler beim Upload und zeigt Mitgliedern keinen Hash", async () => {
  const member = await seedTwoPlayers();
  const body = await (await member.players.$get()).json();
  expect(body.players.map((p) => p.displayName)).toEqual(["Horizon", "lost10"]);
  expect(body.players.every((p) => p.profile === null)).toBe(true);
  expect(JSON.stringify(body)).not.toContain(keyA.slice(0, 6));
  expect(JSON.stringify(body)).not.toContain(keyB);
});

it("zeigt Admins nur die ersten sechs Zeichen des Hashes", async () => {
  await seedTwoPlayers();
  const admin = await login("schlon");
  const text = JSON.stringify(await (await admin.players.$get()).json());
  expect(text).toContain('"keyHint":"a1b2c3"');
  expect(text).not.toContain(keyA);
});

it("lehnt Zuordnung und Entfernen für Nicht-Admins mit 403 ab", async () => {
  const member = await seedTwoPlayers();
  const [first] = (await (await member.players.$get()).json()).players;
  const put = await member.players[":id"].profile.$put({
    param: { id: String(first.id) },
    json: { slug: "tom" },
  });
  expect(put.status).toBe(403);
  const del = await member.players[":id"].profile.$delete({
    param: { id: String(first.id) },
  });
  expect(del.status).toBe(403);
  const rows = database.db.select().from(players).all();
  expect(rows.every((row) => row.profileId === null)).toBe(true);
});

it("ordnet zu, entfernt wieder und lehnt doppelte Zuordnung ab", async () => {
  const member = await seedTwoPlayers();
  const admin = await login("schlon");
  const [one, two] = (await (await admin.players.$get()).json()).players;
  const assign = (id: number, slug: string) =>
    admin.players[":id"].profile.$put({
      param: { id: String(id) },
      json: { slug },
    });

  expect((await assign(one.id, "tom")).status).toBe(200);
  const conflict = await assign(two.id, "tom");
  expect(conflict.status).toBe(409);
  expect(JSON.stringify(await conflict.json())).toMatch(/bereits/);
  expect((await assign(two.id, "gibt-es-nicht")).status).toBe(404);
  expect((await assign(9999, "grill")).status).toBe(404);
  // Dieselbe Zuordnung erneut zu setzen ist kein Konflikt.
  expect((await assign(one.id, "tom")).status).toBe(200);

  const listed = (await (await member.players.$get()).json()).players;
  expect(listed.find((p) => p.id === one.id)?.profile).toMatchObject({
    slug: "tom",
    name: "Tom",
  });

  const removed = await admin.players[":id"].profile.$delete({
    param: { id: String(one.id) },
  });
  expect(removed.status).toBe(200);
  expect(
    (await (await member.players.$get()).json()).players.every(
      (p) => p.profile === null,
    ),
  ).toBe(true);
});

it("behält die Zuordnung, wenn derselbe Schlüssel unter anderem Namen gespeichert wird", async () => {
  const member = await seedTwoPlayers();
  const admin = await login("schlon");
  const horizon = (await (await admin.players.$get()).json()).players.find(
    (p) => p.displayName === "Horizon",
  );
  if (!horizon) throw new Error("Spieler fehlt");
  await admin.players[":id"].profile.$put({
    param: { id: String(horizon.id) },
    json: { slug: "schlon" },
  });

  const later = await member.saves.$post({
    json: save("2".repeat(64), "2026-12-08T00:00:00.000Z", [
      ["Neuer Name", keyB],
    ]),
  });
  expect(later.status).toBe(201);
  // Ein älterer Stand setzt den Namen nicht zurück.
  await member.saves.$post({
    json: save("3".repeat(64), "2026-12-01T00:00:00.000Z", [["Uralt", keyB]]),
  });

  const rows = (await (await member.players.$get()).json()).players;
  expect(rows).toHaveLength(2);
  expect(rows.find((p) => p.id === horizon.id)).toMatchObject({
    displayName: "Neuer Name",
    profile: { slug: "schlon", name: "Schlon" },
  });
});

it("liefert im Spielstand Zuordnungen statt Hashes und speichert keinen Klartext", async () => {
  const member = await seedTwoPlayers();
  const admin = await login("schlon");
  const lost = (await (await admin.players.$get()).json()).players.find(
    (p) => p.displayName === "lost10",
  );
  if (!lost) throw new Error("Spieler fehlt");
  await admin.players[":id"].profile.$put({
    param: { id: String(lost.id) },
    json: { slug: "tom" },
  });
  const { id } = (await (await member.saves.$get()).json()).saves[0];
  const detail = await member.saves[":id"].$get({ param: { id: String(id) } });
  const body = await detail.json();
  if (!("save" in body)) throw new Error("Spielstand fehlt");
  const loaded = body.save;
  const text = JSON.stringify(loaded);
  expect(text).not.toContain(keyA);
  expect(text).not.toContain(keyB);
  expect(loaded.assignments).toHaveLength(3);
  expect(loaded.assignments[0].profile).toMatchObject({ slug: "tom" });
  expect(loaded.assignments[1].profile).toBeNull();
  expect(loaded.assignments[2].playerId).toBeNull();
  for (const row of database.db.select().from(players).all())
    expect(row.accountKey).toMatch(/^[a-f0-9]{64}$/);
});
