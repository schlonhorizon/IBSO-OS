import { randomInt } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Norm, Series } from "@ibso/shared";
import { hc } from "hono/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
} from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { type AppType, createApp } from "../../core/app.ts";
import { setStartPin } from "../../core/auth/pins.ts";
import {
  type AppDatabase,
  applyMigrations,
  initializeDatabase,
  openDatabase,
} from "../../db/client.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { createNorm, seedInitialSeries } from "./service.ts";

const TEST_SESSION_SECRET = "test-session-secret-normen";
const NORMEN_EVENT_TYPES = new Set([
  "norm.created",
  "norm.updated",
  "norm.deleted",
  "series.created",
  "group.renamed",
]);

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
});

afterEach(() => {
  database.sqlite.close();
});

function createTestApp(db: AppDatabase = database.db) {
  return createApp({ db, sessionSecret: TEST_SESSION_SECRET });
}

async function createSessionCookie(
  app: AppType,
  db: AppDatabase = database.db,
  slug = "tom",
) {
  const startPin = randomInt(10000).toString().padStart(4, "0");
  const personalPin = ((Number(startPin) + 1) % 10000)
    .toString()
    .padStart(4, "0");
  await setStartPin(db, slug, startPin);
  const loginRes = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin: startPin }),
  });
  expect(loginRes.status).toBe(200);
  const cookie = loginRes.headers.get("set-cookie")?.split(";")[0] ?? "";
  const pinRes = await app.request("/api/auth/pin", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ pin: personalPin }),
  });
  expect(pinRes.status).toBe(200);
  return cookie;
}

async function createAuthedHelper(
  app: AppType,
  db: AppDatabase = database.db,
  slug = "tom",
) {
  const cookie = await createSessionCookie(app, db, slug);
  const request = (input: string | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("cookie", cookie);
    return app.request(input, { ...init, headers });
  };
  return { cookie, request };
}

function createClient(app: AppType, cookie?: string) {
  return hc<AppType>("http://localhost", {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!cookie) {
        return app.request(input, init);
      }
      const headers = new Headers(init?.headers);
      headers.set("cookie", cookie);
      return app.request(input, { ...init, headers });
    },
  });
}

function getProfileBySlug(slug: string, db: AppDatabase = database.db) {
  const row = db
    .select()
    .from(profiles)
    .all()
    .find((item) => item.slug === slug);
  if (!row) {
    throw new Error(`Profil ${slug} fehlt.`);
  }
  return row;
}

function getNormenEvents(db: AppDatabase = database.db) {
  return db
    .select()
    .from(events)
    .all()
    .filter((event) => NORMEN_EVENT_TYPES.has(event.type));
}

describe("Modul Normen – API", () => {
  it("weist unauthentifizierte Anfragen auf /api/normen/* mit 401 und erzwungenen PIN-Wechsel mit 403 ab", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();

    const unauthChecks = await Promise.all([
      app.request("/api/normen/authors"),
      app.request("/api/normen/groups"),
      app.request("/api/normen/series"),
      app.request("/api/normen/norms"),
      app.request("/api/normen/next?series=1000"),
      app.request("/api/normen/export"),
      app.request("/api/normen/groups/1000", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Ohne Sitzung" }),
      }),
      app.request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesCode: 1000, title: "Ohne Sitzung" }),
      }),
    ]);

    for (const res of unauthChecks) {
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({
        error: {
          code: "unauthorized",
          message: "Anmeldung erforderlich.",
        },
      });
    }

    // Sitzung vor erstem PIN-Wechsel -> 403
    const startPin = randomInt(10000).toString().padStart(4, "0");
    await setStartPin(database.db, "tom", startPin);
    const loginRes = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "tom", pin: startPin }),
    });
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers.get("set-cookie")?.split(";")[0] ?? "";

    const pendingPinRes = await app.request("/api/normen/authors", {
      headers: { cookie },
    });
    expect(pendingPinRes.status).toBe(403);
    expect(await pendingPinRes.json()).toEqual({
      error: {
        code: "pin_change_required",
        message: "Bitte zuerst eine eigene PIN festlegen.",
      },
    });
  });

  it("liefert alle Autoren inkl. Rudolf ohne sensible Felder und das angemeldete Sitzungsprofil", async () => {
    const app = createTestApp();
    const tom = getProfileBySlug("tom");
    const { request } = await createAuthedHelper(app, database.db, "tom");

    const response = await request("/api/normen/authors");

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.currentProfileId).toBe(tom.id);
    expect(body.authors.map((a: { slug: string }) => a.slug)).toEqual([
      "tom",
      "grill",
      "schlon",
      "flxwdns",
      "rudolf",
    ]);
    for (const author of body.authors) {
      expect(author).not.toHaveProperty("pinHash");
      expect(author).not.toHaveProperty("failedAttempts");
    }
  });

  it("benamt Hauptgruppen, entfernt Namen bei leerem Titel und protokolliert group.renamed mit Sitzungs-Akteur", async () => {
    const app = createTestApp();
    const tom = getProfileBySlug("tom");
    const { request } = await createAuthedHelper(app, database.db, "tom");

    const invalid = await request("/api/normen/groups/1500", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Ungültig" }),
    });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({
      error: {
        code: "invalid_group_code",
        message: "Hauptgruppe muss ein Tausender zwischen 1000 und 9000 sein.",
      },
    });

    const rename = await request("/api/normen/groups/1000", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "  Basisbau  " }),
    });
    expect(rename.status).toBe(200);
    expect(await rename.json()).toEqual({ code: 1000, title: "Basisbau" });

    const list1 = await (await request("/api/normen/groups")).json();
    expect(list1).toEqual([{ code: 1000, title: "Basisbau" }]);

    const clear = await request("/api/normen/groups/1000", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   " }),
    });
    expect(clear.status).toBe(200);
    expect(await clear.json()).toEqual({ code: 1000, title: "" });

    const list2 = await (await request("/api/normen/groups")).json();
    expect(list2).toEqual([]);

    const storedEvents = getNormenEvents();
    expect(storedEvents.map((e) => e.type)).toEqual([
      "group.renamed",
      "group.renamed",
    ]);
    expect(storedEvents[0]).toMatchObject({
      actorId: tom.id,
      subjectType: "group",
      subjectId: 1000,
      data: { code: 1000, title: "Basisbau", previousTitle: "" },
    });
  });

  it("verwaltet Reihen (Hunderter, Duplikat, Bearbeiten, Löschen nur wenn leer) und feuert series.created", async () => {
    const app = createTestApp();
    const grill = getProfileBySlug("grill");
    const { request } = await createAuthedHelper(app, database.db, "grill");

    const invalidCode = await request("/api/normen/series", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: 1150, title: "Falsch" }),
    });
    expect(invalidCode.status).toBe(400);

    const created = await request("/api/normen/series", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: 1100,
        title: "Ressourcen",
        description: "Basisverarbeitung",
      }),
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as Series;
    expect(createdBody).toMatchObject({
      code: 1100,
      title: "Ressourcen",
      description: "Basisverarbeitung",
      normCount: 0,
      nextNumber: 1101,
      createdById: grill.id,
    });
    expect(createdBody.createdBy?.slug).toBe("grill");

    const duplicate = await request("/api/normen/series", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: 1100, title: "Nochmals" }),
    });
    expect(duplicate.status).toBe(409);

    const updated = await request("/api/normen/series/1100", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Ressourcen-Normen",
        description: "Aktualisiert",
      }),
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({
      code: 1100,
      title: "Ressourcen-Normen",
      description: "Aktualisiert",
    });

    // Norm anlegen -> Reihe darf nicht löschbar sein
    const normRes = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seriesCode: 1100,
        title: "Schmelzofen-Modul",
      }),
    });
    expect(normRes.status).toBe(201);
    const norm = (await normRes.json()) as Norm;

    const blockedDelete = await request("/api/normen/series/1100", {
      method: "DELETE",
    });
    expect(blockedDelete.status).toBe(409);
    expect(await blockedDelete.json()).toEqual({
      error: {
        code: "series_not_empty",
        message: "Reihe enthält noch Normen und kann nicht gelöscht werden.",
      },
    });

    // Norm löschen -> jetzt ist Reihe leer und löschbar
    expect(
      (
        await request(`/api/normen/norms/${norm.id}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(200);
    const deletedSeries = await request("/api/normen/series/1100", {
      method: "DELETE",
    });
    expect(deletedSeries.status).toBe(200);
    expect(await deletedSeries.json()).toEqual({ ok: true });

    const missingDelete = await request("/api/normen/series/1100", {
      method: "DELETE",
    });
    expect(missingDelete.status).toBe(404);

    const storedEvents = getNormenEvents();
    expect(storedEvents.map((e) => e.type)).toEqual([
      "series.created",
      "norm.created",
      "norm.deleted",
    ]);
    expect(storedEvents.every((e) => e.actorId === grill.id)).toBe(true);
  });

  it("vergibt nächste freie Nummer inkl. Lücken, Standard-Bauplanname und ohne Status-Feld", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const tom = getProfileBySlug("tom");
    const { request } = await createAuthedHelper(app, database.db, "tom");

    const preview1 = await request("/api/normen/next?series=1100");
    expect(preview1.status).toBe(200);
    expect(await preview1.json()).toEqual({
      number: 1101,
      part: 0,
      ibsoId: "IBSO 1101",
    });

    const n1Res = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seriesCode: 1100,
        title: "Fundamentraster 8×8",
        createdById: tom.id,
        tags: "Fundament, Basis",
      }),
    });
    expect(n1Res.status).toBe(201);
    const n1 = (await n1Res.json()) as Norm;
    expect(n1).toMatchObject({
      number: 1101,
      part: 0,
      ibsoId: "IBSO 1101",
      seriesCode: 1100,
      title: "Fundamentraster 8×8",
      blueprintName: "IBSO 1101 - Fundamentraster 8×8",
      tags: "Fundament, Basis",
      createdById: tom.id,
      updatedById: tom.id,
    });
    expect(n1).not.toHaveProperty("status");

    const n2Res = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seriesCode: 1100,
        title: "Stützenblock",
        blueprintName: "Eigener Blueprint",
        createdById: null,
        createdByName: "Altautor",
      }),
    });
    expect(n2Res.status).toBe(201);
    const n2 = (await n2Res.json()) as Norm;
    expect(n2.number).toBe(1102);
    expect(n2.blueprintName).toBe("Eigener Blueprint");
    expect(n2.createdById).toBeNull();
    expect(n2.createdByName).toBe("Altautor");

    // 1101 löschen -> nächste freie Nummer füllt Lücke 1101 wieder
    expect(
      (await request(`/api/normen/norms/${n1.id}`, { method: "DELETE" }))
        .status,
    ).toBe(200);
    const previewGap = await request("/api/normen/next?series=1100");
    expect(await previewGap.json()).toEqual({
      number: 1101,
      part: 0,
      ibsoId: "IBSO 1101",
    });

    const n3Res = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seriesCode: 1100,
        title: "Lückenfüller",
      }),
    });
    expect((await n3Res.json()).ibsoId).toBe("IBSO 1101");
  });

  it("vergibt fortlaufende Teile (-1, -2) und lehnt fehlende Basisnorm ab", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const { request } = await createAuthedHelper(app);

    const missingPreview = await request("/api/normen/next?part_of=1101");
    expect(missingPreview.status).toBe(404);

    const missingCreate = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partOf: 1101, title: "Variante" }),
    });
    expect(missingCreate.status).toBe(404);

    await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seriesCode: 1100, title: "Schmelzer Basis" }),
    });

    const nextPart1 = await request("/api/normen/next?part_of=1101");
    expect(nextPart1.status).toBe(200);
    expect(await nextPart1.json()).toEqual({
      number: 1101,
      part: 1,
      ibsoId: "IBSO 1101-1",
    });

    const part1 = (await (
      await request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partOf: 1101, title: "Schmelzer Mk1" }),
      })
    ).json()) as Norm;
    expect(part1.ibsoId).toBe("IBSO 1101-1");
    expect(part1.blueprintName).toBe("IBSO 1101-1 - Schmelzer Mk1");

    const part2 = (await (
      await request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partOf: 1101, title: "Schmelzer Mk2" }),
      })
    ).json()) as Norm;
    expect(part2.ibsoId).toBe("IBSO 1101-2");
    expect(part2.part).toBe(2);
  });

  it("prüft Wunschnummern (frei, belegt, Hunderter, fehlende Reihe)", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const { request } = await createAuthedHelper(app);

    const manualOk = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: 1105, title: "Sonderbauplan" }),
    });
    expect(manualOk.status).toBe(201);
    expect((await manualOk.json()).ibsoId).toBe("IBSO 1105");

    const taken = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: 1105, title: "Doppelt" }),
    });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({
      error: {
        code: "norm_number_taken",
        message: "IBSO 1105 ist bereits vergeben.",
      },
    });

    const hundred = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: 1100, title: "Hunderter" }),
    });
    expect(hundred.status).toBe(400);

    const noSeries = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ number: 5505, title: "Unbekannte Reihe" }),
    });
    expect(noSeries.status).toBe(400);
  });

  it("meldet 409, wenn eine Reihe voll ist (99 Normen)", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const { request } = await createAuthedHelper(app);

    for (let i = 1; i <= 99; i++) {
      createNorm(
        database.db,
        {
          seriesCode: 1000,
          title: `Norm ${i}`,
          blueprintName: "",
          description: "",
          tags: "",
          createdByName: "",
        },
        null,
      );
    }

    const seriesList = (await (
      await request("/api/normen/series")
    ).json()) as Series[];
    const s1000 = seriesList.find((s) => s.code === 1000);
    expect(s1000?.normCount).toBe(99);
    expect(s1000?.nextNumber).toBeNull();

    const nextFull = await request("/api/normen/next?series=1000");
    expect(nextFull.status).toBe(409);

    const createFull = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seriesCode: 1000, title: "Nummer 100" }),
    });
    expect(createFull.status).toBe(409);
    expect(await createFull.json()).toEqual({
      error: {
        code: "series_full",
        message: "Reihe IBSO 1000 ist voll (99 Normen).",
      },
    });
  });

  it("vergibt bei gleichzeitigem Anlegen eindeutige Nummern und Teile ohne Kollision", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const { request } = await createAuthedHelper(app);

    // 20 gleichzeitige automatische Anfragen in Reihe 1100
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        request("/api/normen/norms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seriesCode: 1100,
            title: `Parallel ${index + 1}`,
          }),
        }),
      ),
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    const created = (await Promise.all(
      responses.map((r) => r.json()),
    )) as Norm[];
    const numbers = created.map((n) => n.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => 1101 + i));

    // 5 gleichzeitige Teil-Anfragen auf 1101
    const partResponses = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        request("/api/normen/norms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partOf: 1101,
            title: `Teil ${index + 1}`,
          }),
        }),
      ),
    );
    expect(partResponses.every((r) => r.status === 201)).toBe(true);
    const parts = (
      (await Promise.all(partResponses.map((r) => r.json()))) as Norm[]
    )
      .map((n) => n.part)
      .sort((a, b) => a - b);
    expect(parts).toEqual([1, 2, 3, 4, 5]);

    // Zwei gleichzeitige Anfragen auf dieselbe Wunschnummer 1150 -> genau eine 201, eine 409
    const manualRace = await Promise.all([
      request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: 1150, title: "Rennen A" }),
      }),
      request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: 1150, title: "Rennen B" }),
      }),
    ]);
    expect(manualRace.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);
  });

  it("bleibt auch über zwei getrennte Datenbankverbindungen kollisionsfrei", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ibso-normen-concurrency-"));
    const file = join(dir, "ibso.db");
    const connA = openDatabase(file);
    const connB = openDatabase(file);
    try {
      applyMigrations(connA.db);
      seedProfiles(connA.db);
      seedInitialSeries(connA.db);

      const appA = createTestApp(connA.db);
      const appB = createTestApp(connB.db);
      const cookie = await createSessionCookie(appA, connA.db, "tom");
      const headers = { "Content-Type": "application/json", cookie };

      const results = await Promise.all([
        appA.request("/api/normen/norms", {
          method: "POST",
          headers,
          body: JSON.stringify({ seriesCode: 1200, title: "Verbindung A1" }),
        }),
        appB.request("/api/normen/norms", {
          method: "POST",
          headers,
          body: JSON.stringify({ seriesCode: 1200, title: "Verbindung B1" }),
        }),
        appA.request("/api/normen/norms", {
          method: "POST",
          headers,
          body: JSON.stringify({ seriesCode: 1200, title: "Verbindung A2" }),
        }),
        appB.request("/api/normen/norms", {
          method: "POST",
          headers,
          body: JSON.stringify({ seriesCode: 1200, title: "Verbindung B2" }),
        }),
      ]);
      expect(results.every((r) => r.status === 201)).toBe(true);
      const nums = ((await Promise.all(results.map((r) => r.json()))) as Norm[])
        .map((n) => n.number)
        .sort((a, b) => a - b);
      expect(nums).toEqual([1201, 1202, 1203, 1204]);
    } finally {
      connA.sqlite.close();
      connB.sqlite.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("bearbeitet Normen inkl. Autor-Wechsel, feuert norm.updated mit Sitzungs-Akteur und liefert einen sauberen Export", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const tom = getProfileBySlug("tom");
    const grill = getProfileBySlug("grill");
    const rudolf = getProfileBySlug("rudolf");
    const schlon = getProfileBySlug("schlon");
    const { request } = await createAuthedHelper(app, database.db, "grill");

    const created = (await (
      await request("/api/normen/norms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seriesCode: 2100,
          title: "Güterbahnhof",
          createdById: tom.id,
        }),
      })
    ).json()) as Norm;

    const updatedRes = await request(`/api/normen/norms/${created.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Güterbahnhof Mk2",
        blueprintName: "IBSO 2101 - Güterbahnhof Mk2",
        description: "Zweispurig mit Signalblock",
        tags: "Zug, Logistik",
        createdById: rudolf.id,
        updatedById: schlon.id,
      }),
    });
    expect(updatedRes.status).toBe(200);
    const updated = (await updatedRes.json()) as Norm;
    expect(updated).toMatchObject({
      title: "Güterbahnhof Mk2",
      description: "Zweispurig mit Signalblock",
      tags: "Zug, Logistik",
      createdById: rudolf.id,
      updatedById: schlon.id,
    });
    expect(updated.createdBy?.slug).toBe("rudolf");
    expect(updated.updatedBy?.slug).toBe("schlon");

    const fetched = await request(`/api/normen/norms/${created.id}`);
    expect(fetched.status).toBe(200);
    expect((await fetched.json()).title).toBe("Güterbahnhof Mk2");

    const notFound = await request("/api/normen/norms/999999");
    expect(notFound.status).toBe(404);

    const exportRes = await request("/api/normen/export");
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="ibso-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(exportRes.headers.get("Cache-Control")).toBe("no-store");
    const exported = await exportRes.json();
    expect(exported.series).toHaveLength(4);
    expect(exported.norms).toHaveLength(1);
    expect(exported.norms[0]).not.toHaveProperty("status");
    expect(exported.profiles).toHaveLength(5);
    expect(exported.profiles[0]).not.toHaveProperty("pinHash");

    const storedEvents = getNormenEvents();
    expect(storedEvents.map((e) => e.type)).toEqual([
      "norm.created",
      "norm.updated",
    ]);
    // Akteur ist stets das angemeldete Sitzungsprofil (Grill), unabhängig vom gewählten Autor/Bearbeiter
    expect(storedEvents.every((e) => e.actorId === grill.id)).toBe(true);
  });

  it("stellt die Normen-Routen typsicher über hc<AppType> bereit", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const cookie = await createSessionCookie(app, database.db, "tom");
    const client = createClient(app, cookie);

    const seriesRes = await client.api.normen.series.$get();
    const seriesList = await seriesRes.json();
    expectTypeOf(seriesList).toEqualTypeOf<Series[]>();
    expect(seriesList).toHaveLength(4);

    const createRes = await client.api.normen.norms.$post({
      json: {
        seriesCode: 1000,
        title: "RPC-Prüfnorm",
      },
    });
    expect(createRes.status).toBe(201);
    if (createRes.status === 201) {
      const created = await createRes.json();
      expectTypeOf(created).toEqualTypeOf<Norm>();
      expect(created.ibsoId).toBe("IBSO 1001");
    }
  });

  it("schreibt alle fünf Normen-Ereignisse stets mit c.var.profile.id als actorId, auch bei Kein Autor oder Fremdautor", async () => {
    seedInitialSeries(database.db);
    const app = createTestApp();
    const tom = getProfileBySlug("tom");
    const grill = getProfileBySlug("grill");
    const rudolf = getProfileBySlug("rudolf");
    const { request } = await createAuthedHelper(app, database.db, "grill");

    // 1. group.renamed
    expect(
      (
        await request("/api/normen/groups/1000", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Grundlagen" }),
        })
      ).status,
    ).toBe(200);

    // 2. series.created (mit explizit keinem Autor)
    expect(
      (
        await request("/api/normen/series", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: 3100,
            title: "Logistik",
            createdById: null,
          }),
        })
      ).status,
    ).toBe(201);

    // 3. norm.created mit „Kein Autor“
    const noAuthorRes = await request("/api/normen/norms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seriesCode: 1000,
        title: "Norm ohne Autor",
        createdById: null,
      }),
    });
    expect(noAuthorRes.status).toBe(201);
    const noAuthorNorm = (await noAuthorRes.json()) as Norm;
    expect(noAuthorNorm.createdById).toBeNull();

    // 4. norm.updated mit Fremdautor Rudolf und „Kein Autor“ als Bearbeiter
    const editRes = await request(`/api/normen/norms/${noAuthorNorm.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Norm ohne Bearbeiter",
        blueprintName: noAuthorNorm.blueprintName,
        description: "",
        tags: "",
        createdById: rudolf.id,
        updatedById: null,
      }),
    });
    expect(editRes.status).toBe(200);
    const editedNorm = (await editRes.json()) as Norm;
    expect(editedNorm.createdById).toBe(rudolf.id);
    expect(editedNorm.updatedById).toBeNull();

    // 5. norm.deleted
    expect(
      (
        await request(`/api/normen/norms/${noAuthorNorm.id}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(200);

    const allEvents = getNormenEvents();
    expect(allEvents.map((event) => event.type)).toEqual([
      "group.renamed",
      "series.created",
      "norm.created",
      "norm.updated",
      "norm.deleted",
    ]);
    expect(allEvents.every((event) => event.actorId === grill.id)).toBe(true);
    expect(allEvents.some((event) => event.actorId === tom.id)).toBe(false);
  });

  it("legt gelöschte Startreihen bei erneutem Datenbankstart nicht wieder an", async () => {
    const dir = await mkdtemp(join(tmpdir(), "ibso-normen-seed-once-"));
    let firstDb: ReturnType<typeof initializeDatabase> | undefined;
    let secondDb: ReturnType<typeof initializeDatabase> | undefined;
    try {
      firstDb = initializeDatabase(dir);
      const app1 = createTestApp(firstDb.db);
      const { request: request1 } = await createAuthedHelper(
        app1,
        firstDb.db,
        "tom",
      );

      const initialSeries = (await (
        await request1("/api/normen/series")
      ).json()) as Series[];
      expect(initialSeries.map((item) => item.code)).toEqual([
        1000, 1100, 1200, 2100,
      ]);

      for (const item of initialSeries) {
        const res = await request1(`/api/normen/series/${item.code}`, {
          method: "DELETE",
        });
        expect(res.status).toBe(200);
      }

      const emptyBeforeRestart = (await (
        await request1("/api/normen/series")
      ).json()) as Series[];
      expect(emptyBeforeRestart).toEqual([]);

      firstDb.sqlite.close();
      firstDb = undefined;

      secondDb = initializeDatabase(dir);
      const app2 = createTestApp(secondDb.db);
      const { request: request2 } = await createAuthedHelper(
        app2,
        secondDb.db,
        "tom",
      );
      const afterRestart = (await (
        await request2("/api/normen/series")
      ).json()) as Series[];
      expect(afterRestart).toEqual([]);
    } finally {
      firstDb?.sqlite.close();
      secondDb?.sqlite.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
