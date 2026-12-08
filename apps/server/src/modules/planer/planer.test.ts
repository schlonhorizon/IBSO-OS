import { randomInt, randomUUID } from "node:crypto";
import {
  calculatePlan,
  type LegacyPlanInput,
  type PlanInput,
  type ProgressChange,
  planTotals,
  resolveProgress,
  type SaveImport,
  toPlanRequest,
  upgradePlanInput,
} from "@ibso/shared/planer";
import { hc } from "hono/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { type AppType, createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { events, profiles } from "../../db/schema.ts";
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
  return { api: client.api.planer, profile };
}

type PlannerApi = Awaited<ReturnType<typeof login>>["api"];

function change(api: PlannerApi, json: ProgressChange) {
  return api.progress.$put({ json });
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
      ["DELETE", "plans/1"],
      ["POST", "progress/import"],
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

  it("übernimmt Spielstände als Mitglied, erhält manuelle Extras und gleicht sie auf Wunsch ab", async () => {
    const { api, profile } = await login("grill");
    const importPath = api.progress.import;
    const extra = "Recipe_Alternate_Screw_C";
    const fromSave = "Recipe_Alternate_Turbofuel_C";
    const hub = "Schematic_6-1_C";
    const mam = "Research_Sulfur_CompactedCoal_C";
    const request: SaveImport = {
      reconcile: false,
      snapshot: {
        sessionName: "Testfabrik",
        playDurationSeconds: 100,
        saveDateTime: "2026-12-07T00:13:24.542Z",
        phase: "GP_Project_Assembly_Phase_2",
        highestPurchasedTier: 6,
        highestAvailableTier: 6,
        hubMilestones: [hub],
        mamNodes: [mam],
        alternateRecipes: [fromSave],
        hardDriveSchematics: ["Schematic_Alternate_TurboFuel_C"],
      },
    };
    expect(profile.isAdmin).toBe(false);
    expect(
      (
        await importPath.$post({
          json: {
            ...request,
            snapshot: { ...request.snapshot, highestAvailableTier: 5 },
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await change(api, {
          category: "alternate",
          gameId: extra,
          enabled: true,
        })
      ).status,
    ).toBe(200);
    expect(
      (await change(api, { category: "hub", gameId: hub, enabled: false }))
        .status,
    ).toBe(200);

    const first = await importPath.$post({ json: request });
    expect(first.status).toBe(200);
    if (first.status !== 200) throw new Error("Import fehlgeschlagen.");
    const { entries, lastUpload } = await first.json();
    expect(entries).toHaveLength(5);
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          category: "phase",
          gameId: request.snapshot.phase,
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
          gameId: fromSave,
          enabled: true,
          source: "spielstand",
        }),
        expect.objectContaining({
          gameId: extra,
          enabled: true,
          source: "manuell",
        }),
      ]),
    );
    expect(lastUpload).toMatchObject({
      uploaderName: profile.name,
      uploadedAt: expect.any(String),
      snapshot: request.snapshot,
    });
    expect(await (await api.progress.$get()).json()).toEqual({
      entries,
      lastUpload,
    });

    const older = {
      ...request,
      reconcile: true,
      snapshot: {
        ...request.snapshot,
        saveDateTime: "2026-12-07T00:13:24Z",
        alternateRecipes: [],
      },
    };
    const warning = await importPath.$post({ json: older });
    expect(warning.status).toBe(409);
    if (warning.status !== 409) throw new Error("Warnung fehlt.");
    expect((await warning.json()).lastUpload).toEqual(lastUpload);
    expect(await (await api.progress.$get()).json()).toEqual({
      entries,
      lastUpload,
    });

    expect((await importPath.$post({ json: request })).status).toBe(200);
    const staleConfirm = await importPath.$post({
      json: { ...older, confirmedUploadId: lastUpload?.id },
    });
    expect(staleConfirm.status).toBe(409);
    if (staleConfirm.status !== 409) throw new Error("Neue Warnung fehlt.");
    const { lastUpload: latest } = await staleConfirm.json();
    const confirmed = await importPath.$post({
      json: { ...older, confirmedUploadId: latest.id },
    });
    expect(confirmed.status).toBe(200);
    if (confirmed.status !== 200)
      throw new Error("Bestätigter Import fehlgeschlagen.");
    const result = await confirmed.json();
    expect(result.entries.map((entry) => entry.gameId).sort()).toEqual(
      [older.snapshot.phase, hub, mam].sort(),
    );
    expect(result.lastUpload?.snapshot).toEqual(older.snapshot);
  });

  it("behält eine manuelle Phase, wenn der Spielstand keine Phase enthält", async () => {
    const { api, profile } = await login("grill");
    const phase = "GP_Project_Assembly_Phase_2";
    expect(
      (await change(api, { category: "phase", gameId: phase })).status,
    ).toBe(200);

    const snapshot: SaveImport["snapshot"] = {
      sessionName: "Testfabrik",
      playDurationSeconds: 100,
      saveDateTime: "2026-12-07T00:13:24.542Z",
      phase: null,
      highestPurchasedTier: 6,
      highestAvailableTier: 6,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    };
    const response = await api.progress.import.$post({
      json: { snapshot, reconcile: false },
    });
    expect(response.status).toBe(200);
    if (response.status !== 200) throw new Error("Import fehlgeschlagen.");
    const { entries } = await response.json();
    expect(entries).toEqual([
      expect.objectContaining({
        category: "phase",
        gameId: phase,
        enabled: true,
        source: "manuell",
        updatedBy: profile.id,
      }),
    ]);
  });

  it("behält die manuelle Quelle eines aktiven Eintrags, wenn der Spielstand ihn enthält", async () => {
    const { api, profile } = await login("grill");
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

    const response = await api.progress.import.$post({
      json: {
        reconcile: false,
        snapshot: {
          sessionName: "Testfabrik",
          playDurationSeconds: 100,
          saveDateTime: "2026-12-07T00:13:24.542Z",
          phase: null,
          highestPurchasedTier: 6,
          highestAvailableTier: 6,
          hubMilestones: [],
          mamNodes: [],
          alternateRecipes: [alternate],
          hardDriveSchematics: [],
        },
      },
    });
    expect(response.status).toBe(200);
    if (response.status !== 200) throw new Error("Import fehlgeschlagen.");
    expect((await response.json()).entries).toEqual([
      expect.objectContaining({
        category: "alternate",
        gameId: alternate,
        enabled: true,
        source: "manuell",
        updatedBy: profile.id,
      }),
    ]);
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
});
