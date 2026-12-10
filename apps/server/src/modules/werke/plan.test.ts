import { randomInt, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";

const pin = randomInt(10000).toString().padStart(4, "0");
const BETON = "Desc_Cement_C";
const WASSER = "Desc_Water_C";
const STAHL = "Desc_SteelPlate_C";

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
let pinHash: string;
let dataDir: string;

beforeAll(async () => {
  pinHash = await hashPin(pin);
});

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
  database.db.update(profiles).set({ pinHash }).run();
  dataDir = mkdtempSync(join(tmpdir(), "werke-plan-"));
  app = createApp({ db: database.db, sessionSecret: randomUUID(), dataDir });
});

afterEach(() => {
  database.sqlite.close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function login(slug = "tom") {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Cookie", cookie);
    if (typeof init.body === "string") {
      headers.set("Content-Type", "application/json");
    }
    return app.request(`/api/werke${path}`, { ...init, headers });
  };
}

type Request = Awaited<ReturnType<typeof login>>;

const send = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

async function werk(request: Request, name: string, status = "in_betrieb") {
  const response = await request("", send("POST", { name, status }));
  expect(response.status).toBe(201);
  return (await response.json()).id as number;
}

async function output(
  request: Request,
  werkId: number,
  product: string,
  rate: number,
  extra: object = {},
) {
  const response = await request(
    `/${werkId}/positionen`,
    send("POST", { kind: "output", product, rate, ...extra }),
  );
  expect(response.status).toBe(201);
  return response.json();
}

async function deliver(
  request: Request,
  toWerkId: number,
  fromWerkId: number,
  product: string,
  rate: number,
) {
  const response = await request(
    `/${toWerkId}/lieferungen`,
    send("POST", { fromWerkId, product, rate }),
  );
  expect(response.status).toBe(201);
  return response.json();
}

async function capacity(request: Request, query = "") {
  const response = await request(`/kapazitaet${query}`);
  expect(response.status).toBe(200);
  return response.json();
}

const betonOf = (result: {
  products: { product: string; [key: string]: unknown }[];
}) => result.products.find((entry) => entry.product === BETON);

const STAGES = [
  {
    machine: "Desc_ConstructorMk1_C",
    machineName: "Konstruktor",
    count: 4,
    recipe: "Recipe_IronPlate_C",
    recipeName: "Eisenplatte",
    clockPercent: 100,
  },
  {
    machine: "Desc_AssemblerMk1_C",
    machineName: "Assembler",
    count: 2,
    recipe: "Recipe_Cement_C",
    recipeName: "Beton",
    clockPercent: 150,
  },
];

const plan = (extra: object = {}) => ({
  planId: 7,
  title: "Betonlinie",
  stages: STAGES,
  inputs: [{ product: WASSER, rate: 120 }],
  deliveries: [],
  outputs: [{ product: BETON, rate: 480 }],
  power: { consumptionMw: 75, generationMw: 0 },
  ...extra,
});

async function recipeOf(request: Request, id: number) {
  const response = await request(`/${id}/rezept`);
  expect(response.status).toBe(200);
  return response.json();
}

describe("Detailplanung-API", () => {
  it("verlangt für die neuen Routen eine Profilsitzung", async () => {
    for (const [method, path] of [
      ["PUT", "/1/plan"],
      ["DELETE", "/1/plan"],
      ["PUT", "/1/modus"],
    ]) {
      const response = await app.request(`/api/werke${path}`, { method });
      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });

  it("neue Werke starten im einfachen Modus ohne Planung", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    const recipe = await recipeOf(request, id);
    expect(recipe.mode).toBe("simple");
    expect(recipe.plan).toBeNull();
  });

  it("PUT /plan setzt den Modus, speichert die Stufen und ersetzt Positionen und Strom", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    await output(request, id, STAHL, 10);
    await request(
      `/${id}/positionen`,
      send("POST", { kind: "input", product: STAHL, rate: 5 }),
    );

    const response = await request(`/${id}/plan`, send("PUT", plan()));
    expect(response.status).toBe(200);
    const saved = await response.json();
    expect(saved).toMatchObject({
      werkId: id,
      mode: "plan",
      planId: 7,
      warnings: [],
    });
    expect(typeof saved.syncedAt).toBe("string");

    const recipe = await recipeOf(request, id);
    expect(recipe.mode).toBe("plan");
    expect(recipe.plan).toMatchObject({
      id: 7,
      title: "Betonlinie",
      stages: STAGES,
      syncedAt: saved.syncedAt,
    });
    expect(
      recipe.inputs.map((entry: { product: string }) => entry.product),
    ).toEqual([WASSER]);
    expect(recipe.inputs[0]).toMatchObject({ rate: 120, unit: "m3" });
    expect(recipe.outputs).toHaveLength(1);
    expect(recipe.outputs[0]).toMatchObject({
      product: BETON,
      productName: "Beton",
      rate: 480,
      free: 480,
    });
    expect(recipe.power).toEqual({ consumptionMw: 75, generationMw: 0 });
  });

  it("ersetzt bei erneutem PUT die vorigen Positionen und die bezogenen Lieferungen", async () => {
    const request = await login();
    const lieferant = await werk(request, "Stahlwerk");
    const id = await werk(request, "Zementwerk");
    await output(request, lieferant, STAHL, 100);
    await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          deliveries: [{ fromWerkId: lieferant, product: STAHL, rate: 40 }],
        }),
      ),
    );
    let recipe = await recipeOf(request, id);
    expect(recipe.deliveries).toHaveLength(1);
    expect(recipe.deliveries[0]).toMatchObject({ product: STAHL, rate: 40 });

    const second = await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          planId: 8,
          title: "Neue Linie",
          stages: [],
          inputs: [],
          deliveries: [{ fromWerkId: lieferant, product: STAHL, rate: 60 }],
          outputs: [{ product: STAHL, rate: 5, byproduct: true }],
          power: { consumptionMw: 0, generationMw: 300 },
        }),
      ),
    );
    expect(second.status).toBe(200);
    recipe = await recipeOf(request, id);
    expect(recipe.plan).toMatchObject({
      id: 8,
      title: "Neue Linie",
      stages: [],
    });
    expect(recipe.inputs).toEqual([]);
    expect(recipe.deliveries).toHaveLength(1);
    expect(recipe.deliveries[0]).toMatchObject({ rate: 60 });
    expect(recipe.outputs).toHaveLength(1);
    expect(recipe.outputs[0]).toMatchObject({
      product: STAHL,
      byproduct: true,
    });
    expect(recipe.power.generationMw).toBe(300);
  });

  it("lässt Lieferungen an andere Werke unberührt und warnt bei zu kleinem Ausgang", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    const empfaenger = await werk(request, "Stahlwerk");
    await output(request, id, BETON, 480);
    await deliver(request, empfaenger, id, BETON, 300);

    const response = await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          outputs: [{ product: BETON, rate: 200 }],
        }),
      ),
    );
    const saved = await response.json();
    expect(saved.warnings).toHaveLength(1);
    expect(saved.warnings[0]).toMatchObject({ status: "ueberbucht" });
    expect(saved.warnings[0].message).toContain("Zementwerk");
    const recipe = await recipeOf(request, id);
    expect(recipe.outputs[0]).toMatchObject({
      planned: 300,
      status: "ueberbucht",
    });
    expect(recipe.outputs[0].deliveries).toHaveLength(1);
  });

  it("warnt, wenn die bezogene Menge den Lieferanten überbucht", async () => {
    const request = await login();
    const lieferant = await werk(request, "Betonwerk");
    const id = await werk(request, "Stahlwerk");
    await output(request, lieferant, BETON, 100);
    const response = await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          inputs: [],
          outputs: [],
          deliveries: [{ fromWerkId: lieferant, product: BETON, rate: 150 }],
        }),
      ),
    );
    const saved = await response.json();
    expect(saved.warnings).toHaveLength(1);
    expect(saved.warnings[0].message).toContain("Betonwerk");
  });

  it("zählt die Planung in der Kapazitätsübersicht mit", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    const stahl = await werk(request, "Stahlwerk");
    await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          power: { consumptionMw: 0, generationMw: 300 },
        }),
      ),
    );
    await deliver(request, stahl, id, BETON, 160);
    const result = await capacity(request);
    expect(betonOf(result)).toMatchObject({
      produced: 480,
      planned: 160,
      free: 320,
      status: "ok",
    });
    expect(result.power.generatedMw).toBe(300);
  });

  it("fasst doppelte Produkte zusammen", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    const response = await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          inputs: [
            { product: WASSER, rate: 20 },
            { product: WASSER, rate: 30 },
          ],
          outputs: [
            { product: BETON, rate: 100, byproduct: true },
            { product: BETON, rate: 50 },
          ],
        }),
      ),
    );
    expect(response.status).toBe(200);
    const recipe = await recipeOf(request, id);
    expect(recipe.inputs).toHaveLength(1);
    expect(recipe.inputs[0].rate).toBe(50);
    expect(recipe.outputs).toHaveLength(1);
    expect(recipe.outputs[0]).toMatchObject({ rate: 150, byproduct: false });
  });

  it("weist ungültige Planungen ab und ändert dabei nichts", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    await output(request, id, STAHL, 10);
    const rejected = async (body: unknown, status: number, code?: string) => {
      const response = await request(`/${id}/plan`, send("PUT", body));
      expect(response.status).toBe(status);
      const data = await response.json();
      expect(data.error.message).toMatch(/\S/);
      if (code) expect(data.error.code).toBe(code);
    };
    await rejected(plan({ planId: 0 }), 400, "validation_error");
    await rejected(plan({ title: "  " }), 400, "validation_error");
    await rejected(
      plan({ outputs: [{ product: BETON, rate: 0 }] }),
      400,
      "validation_error",
    );
    await rejected(
      plan({ outputs: [{ product: BETON, rate: 10, reserve: 20 }] }),
      400,
      "validation_error",
    );
    await rejected(
      plan({ stages: [{ ...STAGES[0], clockPercent: 300 }] }),
      400,
      "validation_error",
    );
    await rejected(
      plan({ inputs: [{ product: "Desc_Gibt_Es_Nicht_C", rate: 1 }] }),
      400,
      "product_unknown",
    );
    await rejected(
      plan({ deliveries: [{ fromWerkId: id, product: BETON, rate: 1 }] }),
      400,
      "self_delivery",
    );
    await rejected(
      plan({ deliveries: [{ fromWerkId: 9999, product: BETON, rate: 1 }] }),
      400,
      "supplier_not_found",
    );
    const missing = await request("/9999/plan", send("PUT", plan()));
    expect(missing.status).toBe(404);

    const recipe = await recipeOf(request, id);
    expect(recipe.mode).toBe("simple");
    expect(recipe.outputs).toHaveLength(1);
    expect(recipe.outputs[0].product).toBe(STAHL);
  });

  it("sperrt im Modus Detailplanung die Handpflege von Rezept, Strom und Lieferungen", async () => {
    const request = await login();
    const lieferant = await werk(request, "Stahlwerk");
    const id = await werk(request, "Zementwerk");
    await output(request, lieferant, BETON, 100);
    await request(
      `/${id}/plan`,
      send(
        "PUT",
        plan({
          deliveries: [{ fromWerkId: lieferant, product: BETON, rate: 10 }],
        }),
      ),
    );
    const recipe = await recipeOf(request, id);
    const positionId = recipe.outputs[0].id as number;
    const deliveryId = recipe.deliveries[0].id as number;

    const attempts: [string, string, unknown][] = [
      ["POST", "/positionen", { kind: "input", product: STAHL, rate: 1 }],
      ["PUT", `/positionen/${positionId}`, { product: BETON, rate: 1 }],
      ["DELETE", `/positionen/${positionId}`, undefined],
      ["PUT", "/strom", { consumptionMw: 1, generationMw: 0 }],
      [
        "POST",
        "/lieferungen",
        { fromWerkId: lieferant, product: STAHL, rate: 1 },
      ],
      [
        "PUT",
        `/lieferungen/${deliveryId}`,
        { fromWerkId: lieferant, product: BETON, rate: 1 },
      ],
      ["DELETE", `/lieferungen/${deliveryId}`, undefined],
    ];
    for (const [method, path, body] of attempts) {
      const response = await request(`/${id}${path}`, send(method, body));
      expect(response.status, `${method} ${path}`).toBe(409);
      expect((await response.json()).error.code).toBe("plan_mode");
    }
    expect(await recipeOf(request, id)).toEqual(recipe);
  });

  it("DELETE /plan löst die Verknüpfung und behält die Positionen als einfaches Rezept", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    await request(`/${id}/plan`, send("PUT", plan()));

    const response = await request(`/${id}/plan`, send("DELETE"));
    expect(response.status).toBe(200);
    const recipe = await response.json();
    expect(recipe.mode).toBe("simple");
    expect(recipe.plan).toBeNull();
    expect(recipe.outputs[0]).toMatchObject({ product: BETON, rate: 480 });
    expect(recipe.inputs).toHaveLength(1);
    expect(recipe.power.consumptionMw).toBe(75);

    // Wieder von Hand bearbeitbar.
    const edit = await request(
      `/${id}/positionen/${recipe.outputs[0].id}`,
      send("PUT", { product: BETON, rate: 100 }),
    );
    expect(edit.status).toBe(200);

    const missing = await request("/9999/plan", send("DELETE"));
    expect(missing.status).toBe(404);
  });

  it("PUT /modus wechselt ohne Planung in Detailplanung und zurück", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    await output(request, id, BETON, 100);

    const toPlan = await request(`/${id}/modus`, send("PUT", { mode: "plan" }));
    expect(toPlan.status).toBe(200);
    const planned = await toPlan.json();
    expect(planned.mode).toBe("plan");
    expect(planned.plan).toBeNull();
    // Die bisherigen Positionen bleiben bis zur ersten Übernahme stehen.
    expect(planned.outputs).toHaveLength(1);

    const toSimple = await request(
      `/${id}/modus`,
      send("PUT", { mode: "simple" }),
    );
    expect(toSimple.status).toBe(200);
    expect((await toSimple.json()).mode).toBe("simple");

    const invalid = await request(`/${id}/modus`, send("PUT", { mode: "x" }));
    expect(invalid.status).toBe(400);
    const missing = await request("/9999/modus", send("PUT", { mode: "plan" }));
    expect(missing.status).toBe(404);
  });

  it("protokolliert Übernahme und Lösen im Ereignisprotokoll", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    await request(`/${id}/plan`, send("PUT", plan()));
    await request(`/${id}/plan`, send("DELETE"));
    const changes = database.db
      .select()
      .from(events)
      .all()
      .filter((entry) => entry.type === "werk.recipe_changed")
      .map((entry) => (entry.data as { change?: string } | null)?.change);
    expect(changes).toEqual(["plan_synced", "plan_unlinked"]);
  });
});
