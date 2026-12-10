import { randomInt, randomUUID } from "node:crypto";
import {
  calculatePlan,
  type LegacyPlanInput,
  type PlanInput,
  type ProgressChange,
  planTotals,
  resolveProgress,
  toPlanRequest,
  upgradePlanInput,
} from "@ibso/shared/planer";
import type { SaveUpload } from "@ibso/shared/savegame";
import { hc } from "hono/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { type AppType, createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { events, events as eventsTable, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { plans } from "./schema.ts";
import { setProgress } from "./service.ts";

const pin = randomInt(10000).toString().padStart(4, "0");
const ironPlate = "Desc_IronPlate_C";
const tutorial = [
  "Schematic_Tutorial1_5_C",
  "Schematic_Tutorial2_C",
  "Schematic_Tutorial3_C",
  "Schematic_Tutorial4_C",
];
const input: LegacyPlanInput = {
  mode: "targets",
  targets: [{ itemId: ironPlate, perMinute: 20 }],
  modifiers: { minerTier: 1, purity: "normal", beltTier: 1, stages: {} },
  recipeChoices: {},
};

const manualRecipe = "Recipe_Alternate_Screw_C";
const recipe = "Recipe_Alternate_Turbofuel_C";
const hub = "Schematic_6-1_C";
const blockedHub = "Schematic_5-1_C";
const mam = "Research_Sulfur_CompactedCoal_C";
const upload: SaveUpload = {
  fileName: "Test.sav",
  fileHash: "a".repeat(64),
  snapshot: {
    sessionName: "Testfabrik",
    playDurationSeconds: 100,
    saveDateTime: "2026-12-07T00:13:24.542Z",
    phase: "GP_Project_Assembly_Phase_2",
    highestPurchasedTier: 6,
    highestAvailableTier: 6,
    hubMilestones: [hub, blockedHub],
    mamNodes: [mam],
    alternateRecipes: [recipe],
    hardDriveSchematics: ["Schematic_Alternate_TurboFuel_C"],
  },
  stats: {
    sinkPoints: ["1000"],
    sinkLevels: [2],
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
    players: [],
    leaderboard: [],
  },
};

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

async function login(slug = "tom") {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const { profile } = await response.json();
  const client = hc<AppType>("http://localhost", {
    fetch: (url: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("Cookie", cookie);
      return app.request(url, { ...init, headers });
    },
  });
  return {
    api: client.api.planer,
    archive: client.api.spielstand.saves,
    profile,
    cookie,
  };
}

type PlannerApi = Awaited<ReturnType<typeof login>>["api"];

function change(api: PlannerApi, json: ProgressChange) {
  return api.progress.$put({ json });
}

async function chooseSave(
  api: PlannerApi,
  id: number,
  snapshot: SaveUpload["snapshot"],
) {
  const response = await api.progress.save[":id"].$put({
    param: { id: String(id) },
    json: snapshot,
  });
  if (response.status !== 200) throw new Error("Wechsel fehlgeschlagen.");
  return response.json();
}

async function createPlan(api: PlannerApi) {
  const response = await api.plans.$post({
    json: { name: "Eisenplatten", input },
  });
  if (response.status !== 201)
    throw new Error("Der Testplan konnte nicht angelegt werden.");
  return (await response.json()).plan;
}

describe("Fabrikplaner-API", () => {
  it("verlangt eine Profilsitzung für jede Route", async () => {
    for (const [method, suffix] of [
      ["GET", "progress"],
      ["PUT", "progress"],
      ["GET", "plans"],
      ["POST", "plans"],
      ["GET", "plans/1"],
      ["PUT", "plans/1"],
      ["DELETE", "plans/1"],
      ["POST", "progress/reconcile"],
      ["PUT", "progress/save/1"],
    ]) {
      const response = await app.request(`/api/planer/${suffix}`, { method });
      expect(response.status, `${method} ${suffix}`).toBe(403);
      expect(
        response.headers.has("www-authenticate"),
        `${method} ${suffix}`,
      ).toBe(false);
      expect(await response.json()).toMatchObject({
        error: { code: "session_required" },
      });
    }
  });

  it("archiviert jeden unterschiedlichen Spielstand und übernimmt nur einen neueren", async () => {
    const { api, archive, profile, cookie } = await login("grill");
    const older = {
      ...upload,
      fileHash: "b".repeat(64),
      snapshot: {
        ...upload.snapshot,
        saveDateTime: "2026-12-07T00:13:24Z",
        alternateRecipes: [],
      },
    };
    expect(profile.isAdmin).toBe(false);
    expect((await api.progress.reconcile.$post()).status).toBe(404);
    expect(
      (
        await archive.$post({
          json: {
            ...upload,
            snapshot: { ...upload.snapshot, highestAvailableTier: 5 },
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await change(api, {
          category: "alternate",
          gameId: manualRecipe,
          enabled: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await change(api, {
          category: "hub",
          gameId: blockedHub,
          enabled: false,
        })
      ).status,
    ).toBe(200);

    const saved = await archive.$post({ json: upload });
    expect(saved.status).toBe(201);
    if (saved.status !== 201) throw new Error("Archivierung fehlgeschlagen.");
    const { id } = await saved.json();
    const progress = await (await api.progress.$get()).json();
    expect(progress.entries).toHaveLength(6);
    expect(progress.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          category: "phase",
          gameId: upload.snapshot.phase,
          enabled: true,
          source: "spielstand",
        }),
        expect.objectContaining({
          gameId: hub,
          enabled: true,
          source: "spielstand",
        }),
        expect.objectContaining({
          gameId: mam,
          enabled: true,
          source: "spielstand",
        }),
        expect.objectContaining({
          gameId: recipe,
          enabled: true,
          source: "spielstand",
        }),
        expect.objectContaining({
          gameId: manualRecipe,
          enabled: true,
          source: "manuell",
        }),
        expect.objectContaining({
          gameId: blockedHub,
          enabled: false,
          source: "manuell",
        }),
      ]),
    );
    expect(progress.lastUpload).toMatchObject({
      id,
      uploaderName: profile.name,
      uploadedAt: expect.any(String),
      snapshot: upload.snapshot,
    });
    expect((await archive.$post({ json: older })).status).toBe(201);
    expect(
      (
        await archive.$post({
          json: {
            ...older,
            fileHash: "c".repeat(64),
            snapshot: {
              ...older.snapshot,
              saveDateTime: upload.snapshot.saveDateTime,
            },
          },
        })
      ).status,
    ).toBe(201);
    expect(await (await api.progress.$get()).json()).toEqual(progress);
    expect(
      (
        await app.request("/api/planer/progress/import", {
          method: "POST",
          headers: { Cookie: cookie },
        })
      ).status,
    ).toBe(404);

    const { archive: adminArchive, profile: admin } = await login("schlon");
    expect(admin.isAdmin).toBe(true);
    expect(
      (await archive[":id"].$delete({ param: { id: String(id) } })).status,
    ).toBe(403);
    expect(
      (await adminArchive[":id"].$delete({ param: { id: String(id) } })).status,
    ).toBe(200);
    expect(
      (await archive[":id"].$get({ param: { id: String(id) } })).status,
    ).toBe(404);
    expect(
      (await adminArchive[":id"].$delete({ param: { id: String(id) } })).status,
    ).toBe(404);

    setProgress(
      database.db,
      { category: "alternate", gameId: recipe, enabled: false },
      profile.id,
      "spielstand",
    );
    const obsolete = "Recipe_Alternate_EnrichedCoal_C";
    setProgress(
      database.db,
      { category: "alternate", gameId: obsolete, enabled: true },
      profile.id,
      "spielstand",
    );
    const reconciled = await api.progress.reconcile.$post();
    expect(reconciled.status).toBe(200);
    if (reconciled.status !== 200) throw new Error("Abgleich fehlgeschlagen.");
    const result = await reconciled.json();
    expect(result.lastUpload).toEqual(progress.lastUpload);
    expect(
      result.entries.find((entry) => entry.gameId === recipe),
    ).toMatchObject({ enabled: true, source: "spielstand" });
    expect(result.entries.some((entry) => entry.gameId === obsolete)).toBe(
      false,
    );
    expect(
      result.entries.filter((entry) => entry.source === "manuell"),
    ).toEqual(progress.entries.filter((entry) => entry.source === "manuell"));
  });

  it("wechselt den aktiven Archivstand, ersetzt nur Spielstand-Einträge und gleicht erneut ab", async () => {
    const { api, archive, profile } = await login("grill");
    const olderSnapshot = {
      ...upload.snapshot,
      sessionName: "Altfabrik",
      saveDateTime: "2026-12-06T00:00:00Z",
      phase: null,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
    };
    const olderId = (await (
      await archive.$post({
        json: { ...upload, fileHash: "e".repeat(64), snapshot: olderSnapshot },
      })
    ).json()) as { id: number };
    const newerId = (await (await archive.$post({ json: upload })).json()) as {
      id: number;
    };
    // Manuell abgewählt bzw. gesetzt: bleibt bei jedem Wechsel erhalten.
    await change(api, { category: "hub", gameId: hub, enabled: false });
    await change(api, {
      category: "alternate",
      gameId: manualRecipe,
      enabled: true,
    });
    const manual = (await (await api.progress.$get()).json()).entries.filter(
      (entry) => entry.source === "manuell",
    );
    expect(manual).toHaveLength(2);

    const events = () => database.db.select().from(eventsTable).all();
    const before = events().length;
    const older = await chooseSave(api, olderId.id, olderSnapshot);
    expect(older.lastUpload).toMatchObject({
      id: olderId.id,
      uploaderName: profile.name,
      snapshot: olderSnapshot,
    });
    expect(older.entries.filter((e) => e.source === "spielstand")).toEqual([]);
    expect(older.entries.filter((e) => e.source === "manuell")).toEqual(manual);
    expect(events().length).toBe(before + 1);

    const back = await chooseSave(api, newerId.id, upload.snapshot);
    expect(back.lastUpload?.id).toBe(newerId.id);
    expect(
      back.entries
        .filter((e) => e.source === "spielstand")
        .map((e) => e.gameId)
        .sort(),
    ).toEqual([blockedHub, mam, recipe, "GP_Project_Assembly_Phase_2"].sort());
    expect(back.entries.filter((e) => e.source === "manuell")).toEqual(manual);

    // Abgleich arbeitet mit dem gewählten Stand, nicht mit dem neuesten.
    await chooseSave(api, olderId.id, olderSnapshot);
    const reconcile = await api.progress.reconcile.$post();
    if (reconcile.status !== 200) throw new Error("Abgleich fehlgeschlagen.");
    const reconciled = await reconcile.json();
    expect(reconciled.lastUpload?.id).toBe(olderId.id);
    expect(reconciled.entries.filter((e) => e.source === "manuell")).toEqual(
      manual,
    );
    expect(reconciled.entries.filter((e) => e.source === "spielstand")).toEqual(
      [],
    );
  });

  it("zeigt einen neuen Upload sofort und lässt gewählte ältere Stände unberührt", async () => {
    const { api, archive } = await login("grill");
    const snapshotAt = (saveDateTime: string) => ({
      ...upload.snapshot,
      saveDateTime,
    });
    const post = async (hash: string, saveDateTime: string) =>
      (
        (await (
          await archive.$post({
            json: {
              ...upload,
              fileHash: hash.repeat(64),
              snapshot: snapshotAt(saveDateTime),
            },
          })
        ).json()) as { id: number }
      ).id;
    const first = await post("1", "2026-12-01T00:00:00Z");
    const second = await post("2", "2026-12-02T00:00:00Z");
    expect((await (await api.progress.$get()).json()).lastUpload?.id).toBe(
      second,
    );

    await chooseSave(api, first, snapshotAt("2026-12-01T00:00:00Z"));
    // Ein älterer Upload verdrängt die Auswahl nicht, ein neuerer ersetzt sie.
    await post("3", "2026-11-01T00:00:00Z");
    expect((await (await api.progress.$get()).json()).lastUpload?.id).toBe(
      first,
    );
    const newest = await post("4", "2026-12-03T00:00:00Z");
    const progress = await (await api.progress.$get()).json();
    expect(progress.lastUpload?.id).toBe(newest);
    expect(progress.lastUpload?.snapshot.saveDateTime).toBe(
      "2026-12-03T00:00:00Z",
    );
  });

  it("validiert Nummer und Snapshot beim Wechsel des Archivstands", async () => {
    const { api } = await login("grill");
    const bad = await api.progress.save[":id"].$put({
      param: { id: "0" },
      json: upload.snapshot,
    });
    expect(bad.status).toBe(400);
    const invalid = await api.progress.save[":id"].$put({
      param: { id: "1" },
      json: { ...upload.snapshot, highestAvailableTier: 1 },
    });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      error: { code: "invalid_input" },
    });
    expect((await (await api.progress.$get()).json()).lastUpload).toBe(
      undefined,
    );
  });

  it("behält manuelle Phase und Quelle bei weiteren Uploads und räumt überholte Spielstand-Einträge auf", async () => {
    const { api, archive, profile } = await login("grill");
    expect((await archive.$post({ json: upload })).status).toBe(201);
    const phase = "GP_Project_Assembly_Phase_4";
    expect(
      (await change(api, { category: "phase", gameId: phase })).status,
    ).toBe(200);
    expect(
      (
        await change(api, {
          category: "alternate",
          gameId: recipe,
          enabled: true,
        })
      ).status,
    ).toBe(200);

    const snapshot = {
      ...upload.snapshot,
      saveDateTime: "2026-12-08T00:00:00Z",
      phase: null,
      hubMilestones: [],
      mamNodes: [],
    };
    expect(
      (
        await archive.$post({
          json: { ...upload, snapshot, fileHash: "d".repeat(64) },
        })
      ).status,
    ).toBe(201);
    const { entries, lastUpload } = await (await api.progress.$get()).json();
    expect(lastUpload?.snapshot).toEqual(snapshot);
    expect(entries).toEqual([
      expect.objectContaining({
        category: "phase",
        gameId: phase,
        enabled: true,
        source: "manuell",
        updatedBy: profile.id,
      }),
      expect.objectContaining({
        category: "alternate",
        gameId: recipe,
        enabled: true,
        source: "manuell",
        updatedBy: profile.id,
      }),
    ]);
  });

  it("validiert Archiv-Routen, listet Kopfdaten und erkennt gleichzeitige Duplikate", async () => {
    for (const [method, suffix] of [
      ["POST", ""],
      ["GET", ""],
      ["GET", "/1"],
      ["DELETE", "/1"],
    ]) {
      const response = await app.request(`/api/spielstand/saves${suffix}`, {
        method,
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({
        error: { code: "session_required" },
      });
    }
    const { archive, cookie } = await login("grill");
    expect(
      (await archive[":id"].$get({ param: { id: "kaputt" } })).status,
    ).toBe(400);
    expect(
      (
        await app.request("/api/spielstand/saves", {
          method: "POST",
          headers: { Cookie: cookie, "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: "x".repeat(1024 * 1024) }),
        })
      ).status,
    ).toBe(413);
    const responses = await Promise.all([
      archive.$post({ json: upload }),
      archive.$post({ json: upload }),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
    const [saved, duplicate] = await Promise.all(
      responses.map((response) => response.json()),
    );
    const result = [saved, duplicate].find((item) => "error" in item);
    expect(result).toMatchObject({ id: 1, error: { code: "duplicate_save" } });
    const recent = {
      ...upload,
      fileHash: "b".repeat(64),
      snapshot: { ...upload.snapshot, saveDateTime: "2026-12-08T00:00:00Z" },
    };
    const recentResponse = await archive.$post({ json: recent });
    expect(recentResponse.status).toBe(201);
    if (recentResponse.status !== 201)
      throw new Error("Archivierung fehlgeschlagen.");
    const recentId = (await recentResponse.json()).id;
    const { saves } = await (await archive.$get()).json();
    expect(saves.map((save) => save.id)).toEqual([recentId, 1]);
    expect(saves[1]).toMatchObject({
      savedAt: upload.snapshot.saveDateTime,
      fileName: upload.fileName,
      fileHash: upload.fileHash,
    });
    expect(saves[1]).not.toHaveProperty("stats");
    expect(saves[1]).not.toHaveProperty("snapshot");
    const detail = await archive[":id"].$get({ param: { id: "1" } });
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ save: { ...upload } });
  });

  it("liest gemeinsamen Fortschritt und hält Profil, Zeitpunkt und Quelle je Eintrag fest", async () => {
    const { api, profile } = await login("grill");
    const { api: reader } = await login();
    expect(await (await api.progress.$get()).json()).toEqual({ entries: [] });

    const phase = "GP_Project_Assembly_Phase_1";
    expect(
      (await change(api, { category: "phase", gameId: phase })).status,
    ).toBe(200);
    expect(
      (
        await change(api, {
          category: "phase",
          gameId: "GP_Project_Assembly_Phase_2",
        })
      ).status,
    ).toBe(200);
    expect(
      (await change(api, { category: "phase", gameId: null })).status,
    ).toBe(200);
    expect(
      (await change(api, { category: "hub", gameId: phase, enabled: true }))
        .status,
    ).toBe(400);
    expect(
      (
        await change(api, {
          category: "hub",
          gameId: tutorial[0],
          enabled: true,
        })
      ).status,
    ).toBe(200);
    const mam = "Research_Sulfur_CompactedCoal_C";
    expect(
      (await change(api, { category: "mam", gameId: mam, enabled: true }))
        .status,
    ).toBe(200);
    const alternate = "Recipe_Alternate_Screw_C";
    expect(
      (
        await change(api, {
          category: "alternate",
          gameId: alternate,
          enabled: true,
        })
      ).status,
    ).toBe(200);

    const { entries } = await (await reader.progress.$get()).json();
    expect(entries).toHaveLength(4);
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          category: "phase",
          gameId: null,
          enabled: false,
        }),
        expect.objectContaining({
          category: "hub",
          gameId: tutorial[0],
          enabled: true,
        }),
        expect.objectContaining({
          category: "mam",
          gameId: mam,
          enabled: true,
        }),
        expect.objectContaining({
          category: "alternate",
          gameId: alternate,
          enabled: true,
        }),
      ]),
    );
    for (const entry of entries) {
      expect(entry).toMatchObject({
        source: "manuell",
        updatedBy: profile.id,
        updatedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.*Z$/),
      });
    }
    expect(resolveProgress(entries).recipeIds).toEqual(
      expect.arrayContaining([alternate, "Recipe_Alternate_EnrichedCoal_C"]),
    );

    setProgress(
      database.db,
      { category: "alternate", gameId: alternate, enabled: false },
      profile.id,
      "spielstand",
    );
    const imported = (await (await reader.progress.$get()).json()).entries.find(
      (entry) => entry.gameId === alternate,
    );
    expect(imported).toMatchObject({ enabled: false, source: "spielstand" });
  });

  it("validiert Planeingaben und berechnet die Summen auf dem Server", async () => {
    const { api, profile } = await login();
    const wrongItem = {
      ...input,
      targets: [{ itemId: "Unbekannt", perMinute: 20 }],
    };
    expect(
      (await api.plans.$post({ json: { name: "Probe", input: wrongItem } }))
        .status,
    ).toBe(400);
    const wrongRecipe = {
      ...input,
      recipeChoices: { [ironPlate]: "Recipe_Alternate_Screw_C" },
    };
    expect(
      (await api.plans.$post({ json: { name: "Probe", input: wrongRecipe } }))
        .status,
    ).toBe(400);
    expect(
      (
        await api.plans.$post({
          json: {
            name: "Probe",
            input,
            expectedProgress: { recipeIds: [], buildingIds: [] },
          },
        })
      ).status,
    ).toBe(409);

    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const plan = await createPlan(api);
    expect(plan).toMatchObject({
      input: upgradePlanInput(input),
      createdBy: profile.id,
      totals: { status: "complete", delivered: { [ironPlate]: 20 } },
    });
    expect(plan.totals).toEqual(
      planTotals(calculatePlan(toPlanRequest(input, plan.progress))),
    );
    expect(database.db.select().from(events).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "planer.plan_created",
          actorId: profile.id,
          subjectId: plan.id,
        }),
      ]),
    );
  });

  it("listet Pläne mit Erstellern und berücksichtigt die Löschberechtigung", async () => {
    const { api } = await login();
    const { api: reader } = await login("grill");
    const plan = await createPlan(api);
    expect(await (await api.plans.$get()).json()).toMatchObject({
      plans: [
        { id: plan.id, name: plan.name, creatorName: "Tom", canDelete: true },
      ],
    });
    expect(await (await reader.plans.$get()).json()).toMatchObject({
      plans: [{ id: plan.id, canDelete: false }],
    });
  });

  it("speichert Quellenlisten und vorhandene Inputs als versionierte Eingaben", async () => {
    const { api } = await login();
    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const ore = "Desc_OreIron_C";
    const normal = {
      itemId: ore,
      extractorId: "Build_MinerMk1_C",
      purity: "normal",
      count: 1,
      clock: 1,
    } as const;
    const versioned: PlanInput = {
      version: 2,
      mode: "targets",
      targets: [{ itemId: ore, perMinute: 100 }],
      sources: [normal, { ...normal, purity: "pure" }],
      existingInputs: [{ itemId: ore, perMinute: 10 }],
      recipeChoices: {},
      modifiers: { stages: {} },
    };
    const invalid = await api.plans.$post({
      json: {
        name: "Probe",
        input: {
          ...versioned,
          sources: [{ ...normal, extractorId: "Build_WaterPump_C" }],
        },
      },
    });
    expect(invalid.status).toBe(400);

    const created = await api.plans.$post({
      json: { name: "Eisenerz", input: versioned },
    });
    if (created.status !== 201)
      throw new Error("Der Quellenplan konnte nicht gespeichert werden.");
    const { plan } = await created.json();
    // 10 Vorrat + 60 normal + 120 rein − 100 geliefert = 90 Überschuss. Zwei Miner ziehen 10 MW.
    expect(plan).toMatchObject({
      input: versioned,
      totals: {
        delivered: { [ore]: 100 },
        surplus: { [ore]: 90 },
        unusedInputs: {},
        powerMw: { min: 10, max: 10 },
      },
    });
    expect(plan.totals.unusedInputs).toEqual({});
    const opened = await api.plans[":id"].$get({
      param: { id: String(plan.id) },
    });
    expect(opened.status).toBe(200);
    expect(await opened.json()).toEqual({ plan });
  });

  it("öffnet mit unveränderten Summen und dupliziert auch nach einer Fortschrittsänderung", async () => {
    const { api } = await login();
    const { api: reader, profile } = await login("grill");
    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const original = await createPlan(api);
    expect(
      (
        await change(api, {
          category: "hub",
          gameId: tutorial[1],
          enabled: false,
        })
      ).status,
    ).toBe(200);
    const current = await createPlan(api);
    expect(current.totals.status).toBe("partial");

    const params = { param: { id: String(original.id) } };
    const response = await reader.plans[":id"].$get(params);
    if (response.status !== 200)
      throw new Error("Der Testplan konnte nicht geöffnet werden.");
    const { plan } = await response.json();
    expect(plan).toEqual(original);
    expect(
      planTotals(calculatePlan(toPlanRequest(plan.input, plan.progress))),
    ).toEqual(original.totals);
    const copied = await reader.plans.$post({
      json: { name: "Kopie", input: plan.input, sourcePlanId: original.id },
    });
    expect(copied.status).toBe(201);
    expect(await copied.json()).toMatchObject({
      plan: {
        createdBy: profile.id,
        progress: original.progress,
        totals: original.totals,
      },
    });
    expect(
      (await reader.plans[":id"].$get({ param: { id: "ungültig" } })).status,
    ).toBe(400);
    expect(
      (await reader.plans[":id"].$get({ param: { id: "999" } })).status,
    ).toBe(404);
  });

  it("wandelt unversionierte Zeilen beider Berechnungsarten beim Öffnen um", async () => {
    const { api, profile } = await login();
    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const { entries } = await (await api.progress.$get()).json();
    const progress = resolveProgress(entries);
    const withInputs: LegacyPlanInput = {
      mode: "inputs",
      targetItemId: ironPlate,
      inputs: [{ itemId: "Desc_IronIngot_C", perMinute: 60 }],
      recipeChoices: {},
      modifiers: input.modifiers,
    };
    for (const stored of [input, withInputs]) {
      const totals = planTotals(
        calculatePlan(
          stored.mode === "targets"
            ? {
                mode: "targets",
                targets: { [ironPlate]: 20 },
                progress,
                modifiers: stored.modifiers,
              }
            : {
                mode: "inputs",
                itemId: ironPlate,
                inputs: { Desc_IronIngot_C: 60 },
                progress,
                modifiers: stored.modifiers,
              },
        ),
      );
      // 20 plates use 30 ore with automatic extraction. 60 ingots give 40 plates.
      expect(totals.delivered[ironPlate]).toBeCloseTo(
        stored.mode === "targets" ? 20 : 40,
      );
      const row = database.db
        .insert(plans)
        .values({
          name: "Altplan",
          input: stored,
          createdBy: profile.id,
          progress,
          totals,
        })
        .returning()
        .get();
      const response = await api.plans[":id"].$get({
        param: { id: String(row.id) },
      });
      if (response.status !== 200)
        throw new Error("Der Altplan konnte nicht geöffnet werden.");
      const { plan } = await response.json();
      expect(plan.input).toEqual({
        ...upgradePlanInput(stored),
        version: 2,
        existingInputs: stored.mode === "targets" ? [] : withInputs.inputs,
      });
      expect(
        planTotals(calculatePlan(toPlanRequest(plan.input, plan.progress))),
      ).toEqual(totals);
      expect(
        database.db
          .select()
          .from(plans)
          .all()
          .find(({ id }) => id === row.id)?.input,
      ).toEqual(stored);
    }
  });

  it("lässt nur Verwaltung und Ersteller löschen", async () => {
    const { api } = await login();
    const { api: outsider } = await login("grill");
    const { api: admin } = await login("schlon");
    const plan = await createPlan(api);
    const params = { param: { id: String(plan.id) } };
    expect((await outsider.plans[":id"].$delete(params)).status).toBe(403);
    expect((await api.plans[":id"].$get(params)).status).toBe(200);
    expect((await admin.plans[":id"].$delete(params)).status).toBe(200);
    expect((await api.plans[":id"].$get(params)).status).toBe(404);

    const ownPlan = await createPlan(api);
    expect(
      (await api.plans[":id"].$delete({ param: { id: String(ownPlan.id) } }))
        .status,
    ).toBe(200);
  });

  it("ändert einen Plan: Name, Eingaben, Summen und Fortschrittsstand", async () => {
    const { api, profile } = await login();
    const { api: outsider } = await login("grill");
    const { api: admin } = await login("schlon");
    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const original = await createPlan(api);
    const params = { param: { id: String(original.id) } };
    const bigger: LegacyPlanInput = {
      ...input,
      targets: [{ itemId: ironPlate, perMinute: 45 }],
    };

    const updated = await api.plans[":id"].$put({
      ...params,
      json: { name: "Mehr Eisenplatten", input: bigger },
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      plan: {
        id: original.id,
        name: "Mehr Eisenplatten",
        createdBy: profile.id,
        progress: original.progress,
        input: upgradePlanInput(bigger),
        totals: { status: "complete", delivered: { [ironPlate]: 45 } },
      },
    });
    const stored = await (await api.plans[":id"].$get(params)).json();
    expect(stored).toMatchObject({
      plan: {
        name: "Mehr Eisenplatten",
        totals: { delivered: { [ironPlate]: 45 } },
      },
    });
    expect((await (await api.plans.$get()).json()).plans).toHaveLength(1);
    expect(database.db.select().from(events).all()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "planer.plan_updated",
          actorId: profile.id,
          subjectId: original.id,
        }),
      ]),
    );

    // Die Verwaltung darf ändern, andere Profile nicht.
    expect(
      (
        await outsider.plans[":id"].$put({
          ...params,
          json: { name: "Fremd", input },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await admin.plans[":id"].$put({
          ...params,
          json: { name: "Verwaltung", input },
        })
      ).status,
    ).toBe(200);

    // Ungültige oder unbekannte Anfragen ändern nichts.
    expect(
      (
        await api.plans[":id"].$put({
          ...params,
          json: { name: "", input },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api.plans[":id"].$put({
          param: { id: "ungültig" },
          json: { name: "Probe", input },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api.plans[":id"].$put({
          param: { id: "999" },
          json: { name: "Probe", input },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await api.plans[":id"].$put({
          ...params,
          json: {
            name: "Probe",
            input: {
              ...input,
              recipeChoices: { [ironPlate]: manualRecipe },
            },
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api.plans[":id"].$put({
          ...params,
          json: {
            name: "Probe",
            input,
            expectedProgress: { recipeIds: [], buildingIds: [] },
          },
        })
      ).status,
    ).toBe(409);
    expect(
      (await (await api.plans[":id"].$get(params)).json()) as {
        plan: { name: string };
      },
    ).toMatchObject({ plan: { name: "Verwaltung" } });
  });

  it("übernimmt beim Ändern den aktuellen Gruppenfortschritt nur auf Anfrage", async () => {
    const { api } = await login();
    for (const gameId of tutorial)
      expect(
        (await change(api, { category: "hub", gameId, enabled: true })).status,
      ).toBe(200);
    const original = await createPlan(api);
    const params = { param: { id: String(original.id) } };
    expect(
      (
        await change(api, {
          category: "hub",
          gameId: tutorial[1],
          enabled: false,
        })
      ).status,
    ).toBe(200);
    const live = resolveProgress(
      (await (await api.progress.$get()).json()).entries,
    );

    // Ohne Angabe bleibt der gespeicherte Stand, die Summen auch.
    const kept = await api.plans[":id"].$put({
      ...params,
      json: { name: "Gleicher Stand", input },
    });
    expect(kept.status).toBe(200);
    expect(await kept.json()).toMatchObject({
      plan: { progress: original.progress, totals: original.totals },
    });
    // Der gespeicherte Stand darf ausdrücklich bestätigt werden.
    expect(
      (
        await api.plans[":id"].$put({
          ...params,
          json: {
            name: "Gleicher Stand",
            input,
            expectedProgress: {
              recipeIds: [...original.progress.recipeIds],
              buildingIds: [...original.progress.buildingIds],
            },
          },
        })
      ).status,
    ).toBe(200);
    // Mit dem aktuellen Stand rechnet der Plan neu (hier: unvollständig).
    const refreshed = await api.plans[":id"].$put({
      ...params,
      json: {
        name: "Neuer Stand",
        input,
        expectedProgress: {
          recipeIds: [...live.recipeIds],
          buildingIds: [...live.buildingIds],
        },
      },
    });
    expect(refreshed.status).toBe(200);
    expect(await refreshed.json()).toMatchObject({
      plan: {
        progress: live,
        totals: { status: "partial" },
      },
    });
  });
});
