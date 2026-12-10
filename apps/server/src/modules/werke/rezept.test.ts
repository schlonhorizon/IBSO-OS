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
  dataDir = mkdtempSync(join(tmpdir(), "werke-rezept-"));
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

describe("Rezept-API", () => {
  it("verlangt für jede neue Route eine Profilsitzung", async () => {
    for (const [method, path] of [
      ["GET", "/kapazitaet"],
      ["GET", "/1/rezept"],
      ["PUT", "/1/strom"],
      ["POST", "/1/positionen"],
      ["PUT", "/1/positionen/1"],
      ["DELETE", "/1/positionen/1"],
      ["POST", "/1/lieferungen"],
      ["PUT", "/1/lieferungen/1"],
      ["DELETE", "/1/lieferungen/1"],
    ]) {
      const response = await app.request(`/api/werke${path}`, { method });
      expect(response.status, `${method} ${path}`).toBe(403);
    }
  });

  it("pflegt Eingänge, Ausgänge, Nebenprodukte und Reserve", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    const created = await output(request, id, BETON, 480, { reserve: 200 });
    expect(created.outputs[0]).toMatchObject({
      product: BETON,
      productName: "Beton",
      unit: "items",
      rate: 480,
      reserve: 200,
      byproduct: false,
      planned: 0,
      free: 280,
      status: "ok",
    });
    const wasser = await request(
      `/${id}/positionen`,
      send("POST", {
        kind: "output",
        product: WASSER,
        rate: 30,
        byproduct: true,
      }),
    );
    const afterWater = await wasser.json();
    expect(
      afterWater.outputs.map((o: { product: string }) => o.product),
    ).toEqual([BETON, WASSER]);
    expect(afterWater.outputs[1]).toMatchObject({
      unit: "m3",
      byproduct: true,
    });
    const input = await request(
      `/${id}/positionen`,
      send("POST", { kind: "input", product: "Desc_Stone_C", rate: 90 }),
    );
    expect((await input.json()).inputs).toHaveLength(1);

    const positionId = created.outputs[0].id;
    const updated = await request(
      `/${id}/positionen/${positionId}`,
      send("PUT", { product: BETON, rate: 500, reserve: 100 }),
    );
    expect(updated.status).toBe(200);
    expect((await updated.json()).outputs[0]).toMatchObject({
      rate: 500,
      reserve: 100,
    });
    const removed = await request(
      `/${id}/positionen/${positionId}`,
      send("DELETE"),
    );
    expect(removed.status).toBe(200);
    expect(
      (await removed.json()).outputs.map((o: { product: string }) => o.product),
    ).toEqual([WASSER]);
    expect(
      database.db
        .select()
        .from(events)
        .all()
        .filter((e) => e.type === "werk.recipe_changed"),
    ).toHaveLength(5);
  });

  it("weist ungültige Positionen auf Deutsch ab", async () => {
    const request = await login();
    const id = await werk(request, "Zementwerk");
    for (const body of [
      { kind: "output", product: BETON, rate: 0 },
      { kind: "output", product: BETON, rate: -5 },
      { kind: "output", product: BETON, rate: 10, reserve: 11 },
      { kind: "output", product: BETON, rate: 10, reserve: -1 },
      { kind: "output", product: "", rate: 10 },
      { kind: "sonst", product: BETON, rate: 10 },
    ]) {
      const response = await request(`/${id}/positionen`, send("POST", body));
      expect(response.status, JSON.stringify(body)).toBe(400);
      expect((await response.json()).error.code).toBe("validation_error");
    }
    const unknown = await request(
      `/${id}/positionen`,
      send("POST", { kind: "output", product: "Desc_Gibts_Nicht_C", rate: 1 }),
    );
    expect(unknown.status).toBe(400);
    expect((await unknown.json()).error.code).toBe("product_unknown");
    await output(request, id, BETON, 10);
    const duplicate = await request(
      `/${id}/positionen`,
      send("POST", { kind: "output", product: BETON, rate: 5 }),
    );
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).error.code).toBe("position_exists");
    expect(
      (
        await request(
          "/999/positionen",
          send("POST", { kind: "input", product: BETON, rate: 1 }),
        )
      ).status,
    ).toBe(404);
    expect(
      (await request(`/${id}/positionen/999`, send("DELETE"))).status,
    ).toBe(404);
    expect(
      (await request(`/${id}/positionen/abc`, send("DELETE"))).status,
    ).toBe(404);
  });

  it("speichert Stromverbrauch und -erzeugung", async () => {
    const request = await login();
    const id = await werk(request, "Kraftwerk");
    const response = await request(
      `/${id}/strom`,
      send("PUT", { consumptionMw: 2.5, generationMw: 300 }),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).power).toEqual({
      consumptionMw: 2.5,
      generationMw: 300,
    });
    const invalid = await request(
      `/${id}/strom`,
      send("PUT", { consumptionMw: -1, generationMw: 0 }),
    );
    expect(invalid.status).toBe(400);
    expect(
      (
        await request(
          "/999/strom",
          send("PUT", { consumptionMw: 0, generationMw: 0 }),
        )
      ).status,
    ).toBe(404);
  });

  it("Beispiel: Beton 480/min, Stahlwerk bezieht 160/min → frei 320, dann 600/min → Warnung und überbucht", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    await output(request, beton, BETON, 480);

    const first = await deliver(request, stahl, beton, BETON, 160);
    expect(first.warning).toBeNull();
    expect(betonOf(await capacity(request))).toMatchObject({
      produced: 480,
      planned: 160,
      reserve: 0,
      free: 320,
      status: "ok",
    });

    const response = await request(
      `/${stahl}/lieferungen/${first.id}`,
      send("PUT", { fromWerkId: beton, product: BETON, rate: 600 }),
    );
    expect(response.status).toBe(200);
    const saved = await response.json();
    expect(saved.warning).toMatchObject({ status: "ueberbucht" });
    expect(saved.warning.message).toContain("Überbucht");
    expect(saved.warning.message).toContain("Betonwerk");
    expect(betonOf(await capacity(request))).toMatchObject({
      planned: 600,
      free: -120,
      status: "ueberbucht",
    });
  });

  it("nennt je Produkt Erzeuger und Bezieher, geplante Werke nur auf Wunsch", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    const neu = await werk(request, "Neues Werk", "geplant");
    await output(request, beton, BETON, 480, { reserve: 40 });
    await deliver(request, stahl, beton, BETON, 160);
    await deliver(request, neu, beton, BETON, 90);

    const standard = betonOf(await capacity(request));
    expect(standard).toMatchObject({
      producers: [
        { werk: { id: beton, name: "Betonwerk" }, rate: 480, reserve: 40 },
      ],
      deliveries: [
        {
          from: { id: beton },
          to: { id: stahl, name: "Stahlwerk" },
          rate: 160,
        },
      ],
    });
    const mitPlan = betonOf(await capacity(request, "?includePlanned=true"));
    expect(mitPlan?.deliveries).toHaveLength(2);
  });

  it("Beispiel: Reserve 200 bei Beton, Lieferung 300 → Reserve-Warnung", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    await output(request, beton, BETON, 480, { reserve: 200 });
    const saved = await deliver(request, stahl, beton, BETON, 300);
    expect(saved.warning).toMatchObject({ status: "reserve" });
    expect(betonOf(await capacity(request))).toMatchObject({
      reserve: 200,
      free: -20,
      status: "reserve",
    });
  });

  it("Beispiel: Kraftwerk 300 MW, Werke verbrauchen 250 MW → frei 50 MW", async () => {
    const request = await login();
    const kraft = await werk(request, "Kraftwerk");
    const a = await werk(request, "Werk A");
    const b = await werk(request, "Werk B");
    const power = (id: number, consumptionMw: number, generationMw: number) =>
      request(`/${id}/strom`, send("PUT", { consumptionMw, generationMw }));
    await power(kraft, 0, 300);
    await power(a, 100, 0);
    await power(b, 150, 0);
    expect((await capacity(request)).power).toEqual({
      generatedMw: 300,
      consumedMw: 250,
      freeMw: 50,
    });
  });

  it("zählt geplante und im Bau befindliche Werke nur auf Wunsch mit", async () => {
    const request = await login();
    const laufend = await werk(request, "Betonwerk");
    const geplant = await werk(request, "Zweites Betonwerk", "geplant");
    await output(request, laufend, BETON, 100);
    await output(request, geplant, BETON, 50);
    await request(
      `/${geplant}/strom`,
      send("PUT", { consumptionMw: 20, generationMw: 0 }),
    );
    const standard = await capacity(request);
    expect(standard.includePlanned).toBe(false);
    expect(betonOf(standard)?.produced).toBe(100);
    expect(standard.power.consumedMw).toBe(0);
    const plan = await capacity(request, "?includePlanned=true");
    expect(plan.includePlanned).toBe(true);
    expect(betonOf(plan)?.produced).toBe(150);
    expect(plan.power.consumedMw).toBe(20);
    expect((await request("/kapazitaet?includePlanned=ja")).status).toBe(400);
  });

  it("Stilllegung oder Archivierung des Lieferanten macht den Empfänger unterversorgt", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    await output(request, beton, BETON, 480);
    await deliver(request, stahl, beton, BETON, 160);
    expect((await capacity(request)).undersupplied).toEqual([]);

    const stilllegen = await request(
      `/${beton}`,
      send("PUT", { name: "Betonwerk", status: "stillgelegt" }),
    );
    expect(stilllegen.status).toBe(200);
    const stillgelegt = await capacity(request);
    expect(stillgelegt.undersupplied).toHaveLength(1);
    expect(stillgelegt.undersupplied[0]).toMatchObject({
      werk: { id: stahl, name: "Stahlwerk" },
      missing: [
        {
          from: { id: beton },
          product: BETON,
          productName: "Beton",
          rate: 160,
          reason: "stillgelegt",
        },
      ],
    });
    expect(betonOf(stillgelegt)).toBeUndefined();
    const recipe = await (await request(`/${stahl}/rezept`)).json();
    expect(recipe.deliveries[0].gap).toBe("stillgelegt");

    await request(
      `/${beton}`,
      send("PUT", { name: "Betonwerk", status: "in_betrieb" }),
    );
    expect((await capacity(request)).undersupplied).toEqual([]);
    await request(`/${beton}/archive`, send("POST"));
    expect((await capacity(request)).undersupplied[0].missing[0].reason).toBe(
      "archiviert",
    );
  });

  it("verbietet Selbstbelieferung und prüft Lieferant, Produkt und Doppelte", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    const self = await request(
      `/${beton}/lieferungen`,
      send("POST", { fromWerkId: beton, product: BETON, rate: 5 }),
    );
    expect(self.status).toBe(400);
    expect((await self.json()).error).toEqual({
      code: "self_delivery",
      message: "Ein Werk kann sich nicht selbst beliefern.",
    });
    const missing = await request(
      `/${stahl}/lieferungen`,
      send("POST", { fromWerkId: 999, product: BETON, rate: 5 }),
    );
    expect((await missing.json()).error.code).toBe("supplier_not_found");
    const product = await request(
      `/${stahl}/lieferungen`,
      send("POST", { fromWerkId: beton, product: "Nix", rate: 5 }),
    );
    expect((await product.json()).error.code).toBe("product_unknown");
    const rate = await request(
      `/${stahl}/lieferungen`,
      send("POST", { fromWerkId: beton, product: BETON, rate: 0 }),
    );
    expect((await rate.json()).error.code).toBe("validation_error");
    const saved = await deliver(request, stahl, beton, BETON, 5);
    const twice = await request(
      `/${stahl}/lieferungen`,
      send("POST", { fromWerkId: beton, product: BETON, rate: 6 }),
    );
    expect(twice.status).toBe(409);
    // Ändern auf Selbstbelieferung bleibt verboten.
    const selfUpdate = await request(
      `/${stahl}/lieferungen/${saved.id}`,
      send("PUT", { fromWerkId: stahl, product: BETON, rate: 5 }),
    );
    expect((await selfUpdate.json()).error.code).toBe("self_delivery");
    // Die Datenbank erzwingt es zusätzlich.
    expect(() =>
      database.sqlite.exec(
        `INSERT INTO werk_deliveries (from_werk_id, to_werk_id, product, rate_per_min) VALUES (${stahl}, ${stahl}, 'x', 1)`,
      ),
    ).toThrow();
  });

  it("warnt für ein nicht erzeugtes Produkt und löscht Lieferungen nur beim Empfänger", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    const saved = await deliver(request, stahl, beton, STAHL, 10);
    expect(saved.warning).toMatchObject({ status: "ueberbucht" });
    const recipe = await (await request(`/${beton}/rezept`)).json();
    expect(recipe.orphanDeliveries).toMatchObject([
      { id: saved.id, product: STAHL, to: { id: stahl }, rate: 10 },
    ]);
    // Falscher Empfänger: 404, nichts gelöscht.
    expect(
      (await request(`/${beton}/lieferungen/${saved.id}`, send("DELETE")))
        .status,
    ).toBe(404);
    expect(
      (await request(`/${stahl}/lieferungen/${saved.id}`, send("DELETE")))
        .status,
    ).toBe(200);
    expect(
      (await (await request(`/${stahl}/rezept`)).json()).deliveries,
    ).toEqual([]);
  });

  it("zeigt die Verteilung je Ausgang mit Rest frei", async () => {
    const request = await login();
    const beton = await werk(request, "Betonwerk");
    const stahl = await werk(request, "Stahlwerk");
    const bau = await werk(request, "Bauhof");
    await output(request, beton, BETON, 480, { reserve: 100 });
    await deliver(request, stahl, beton, BETON, 160);
    await deliver(request, bau, beton, BETON, 40);
    const recipe = await (await request(`/${beton}/rezept`)).json();
    expect(recipe.outputs).toHaveLength(1);
    expect(recipe.outputs[0]).toMatchObject({
      rate: 480,
      reserve: 100,
      planned: 200,
      free: 180,
      status: "ok",
      deliveries: [
        { to: { id: stahl, name: "Stahlwerk" }, rate: 160 },
        { to: { id: bau, name: "Bauhof" }, rate: 40 },
      ],
    });
    const incoming = await (await request(`/${stahl}/rezept`)).json();
    expect(incoming.deliveries).toMatchObject([
      { from: { id: beton }, product: BETON, rate: 160, gap: null },
    ]);
  });
});
