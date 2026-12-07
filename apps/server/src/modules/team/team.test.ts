import { randomInt, randomUUID } from "node:crypto";
import type { TeamMember } from "@ibso/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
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
import { type AppEnv, type AppType, createApp } from "../../core/app.ts";
import { setStartPin } from "../../core/auth/pins.ts";
import { createEventEmitter } from "../../core/events.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { router as teamRouter } from "./routes.ts";
import { profileDetails } from "./schema.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
});

afterEach(() => {
  database.sqlite.close();
});

function createTestApp() {
  return createApp({
    db: database.db,
    sessionSecret: randomUUID(),
  });
}

async function loginWithStartPin(app: AppType, slug = "tom") {
  const startPin = randomInt(10000).toString().padStart(4, "0");
  await setStartPin(database.db, slug, startPin);
  const loginRes = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin: startPin }),
  });
  expect(loginRes.status).toBe(200);
  const cookie = loginRes.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { cookie, startPin };
}

async function createAuthenticatedClient(app: AppType, slug = "tom") {
  const { cookie, startPin } = await loginWithStartPin(app, slug);
  const personalPin = ((Number(startPin) + 1) % 10000)
    .toString()
    .padStart(4, "0");
  const pinRes = await app.request("/api/auth/pin", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({ pin: personalPin }),
  });
  expect(pinRes.status).toBe(200);

  const client = hc<AppType>("http://localhost", {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("cookie", cookie);
      return app.request(input, { ...init, headers });
    },
  });

  const request = (input: string | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("cookie", cookie);
    return app.request(input, { ...init, headers });
  };

  return { cookie, client, request };
}

describe("Team-API (/api/team)", () => {
  it("lehnt Anfragen ohne gültige Sitzung ab und speichert nichts", async () => {
    const app = createTestApp();

    const listRes = await app.request("/api/team/profiles");
    expect(listRes.status).toBe(403);
    expect(await listRes.json()).toEqual({
      error: { code: "session_required", message: "Anmeldung erforderlich." },
    });

    const detailRes = await app.request("/api/team/profiles/tom");
    expect(detailRes.status).toBe(403);
    expect(await detailRes.json()).toEqual({
      error: { code: "session_required", message: "Anmeldung erforderlich." },
    });

    const updateRes = await app.request("/api/team/profiles/tom", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Unbefugt" }),
    });
    expect(updateRes.status).toBe(403);
    expect(await updateRes.json()).toEqual({
      error: { code: "session_required", message: "Anmeldung erforderlich." },
    });

    expect(database.db.select().from(profileDetails).all()).toHaveLength(0);
    expect(
      database.db
        .select()
        .from(events)
        .where(eq(events.type, "profile.updated"))
        .all(),
    ).toHaveLength(0);
  });

  it("lehnt Team-Zugriffe vor Vergabe einer eigenen PIN mit 403 ab", async () => {
    const app = createTestApp();
    const { cookie } = await loginWithStartPin(app, "tom");

    const response = await app.request("/api/team/profiles/tom", {
      method: "PUT",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ title: "Noch nicht freigeschaltet" }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: {
        code: "pin_change_required",
        message: "Bitte zuerst eine eigene PIN festlegen.",
      },
    });
    expect(database.db.select().from(profileDetails).all()).toHaveLength(0);
  });

  it("verweigert im direkten Team-Router das Speichern ohne Sitzungsprofil", async () => {
    const emit = createEventEmitter(database.db);
    const directApp = new Hono<AppEnv>()
      .use("/api/*", async (c, next) => {
        c.set("db", database.db);
        c.set("emit", emit);
        await next();
      })
      .route("/api/team", teamRouter);

    const response = await directApp.request("/api/team/profiles/rudolf", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Ohne Sitzung" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "session_required", message: "Anmeldung erforderlich." },
    });
    expect(database.db.select().from(profileDetails).all()).toHaveLength(0);
    expect(
      database.db
        .select()
        .from(events)
        .where(eq(events.type, "profile.updated"))
        .all(),
    ).toHaveLength(0);
  });

  it("liefert alle Mitarbeiter mit automatischer Personalnummer und Rudolf als Spaßmitarbeiter", async () => {
    const app = createTestApp();
    const { client } = await createAuthenticatedClient(app);
    const response = await client.api.team.profiles.$get();

    expect(response.status).toBe(200);
    const members = await response.json();
    expectTypeOf(members).toEqualTypeOf<TeamMember[]>();

    expect(members.map((m) => [m.slug, m.personnelNumber, m.isFun])).toEqual([
      ["tom", "IBSO-PN-0001", false],
      ["grill", "IBSO-PN-0002", false],
      ["schlon", "IBSO-PN-0003", false],
      ["flxwdns", "IBSO-PN-0004", false],
      ["rudolf", "IBSO-PN-0005", true],
    ]);

    const flxwdns = members.find((m) => m.slug === "flxwdns");
    expect(flxwdns).toMatchObject({
      personnelNumber: "IBSO-PN-0004",
      clearanceLevel: 1,
      status: "im Dienst",
      payGrade: "",
      favoriteResource: "",
    });

    const rudolf = members.find((m) => m.slug === "rudolf");
    expect(rudolf).toMatchObject({
      isFun: true,
      title: "Spaßmitarbeiter",
      motto: "Ich bleibe cool.",
    });
  });

  it("liefert ein einzelnes Profil per Slug und 404 bei unbekanntem Slug", async () => {
    const app = createTestApp();
    const { client } = await createAuthenticatedClient(app);

    const found = await client.api.team.profiles[":slug"].$get({
      param: { slug: "schlon" },
    });
    expect(found.status).toBe(200);
    expect(await found.json()).toMatchObject({
      slug: "schlon",
      name: "Schlon",
      isAdmin: true,
      personnelNumber: "IBSO-PN-0003",
    });

    const missing = await client.api.team.profiles[":slug"].$get({
      param: { slug: "niemand" },
    });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      error: { code: "profile_not_found", message: "Profil nicht gefunden." },
    });
  });

  it("aktualisiert alle Aktenfelder, nutzt nur die Sitzung als Ereignis-Urheber und ignoriert Client-actorId", async () => {
    const app = createTestApp();
    const { request } = await createAuthenticatedClient(app, "schlon");

    const response = await request("/api/team/profiles/tom", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "  Leiter Logistik  ",
        specialty: "Zugnetze",
        favoritePart: "Fließband Mk5",
        motto: "Kein Engpass bleibt ungestraft.",
        bio: "Plant Bahnstrecken über das gesamte Festland.",
        payGrade: "IBSO-E4",
        clearanceLevel: 4,
        favoriteResource: "Caterium-Erz",
        status: "verschollen in der Höhle",
        actorId: 5,
      }),
    });

    expect(response.status).toBe(200);
    const updated = await response.json();
    expect(updated).toMatchObject({
      slug: "tom",
      personnelNumber: "IBSO-PN-0001",
      title: "Leiter Logistik",
      specialty: "Zugnetze",
      favoritePart: "Fließband Mk5",
      motto: "Kein Engpass bleibt ungestraft.",
      bio: "Plant Bahnstrecken über das gesamte Festland.",
      payGrade: "IBSO-E4",
      clearanceLevel: 4,
      favoriteResource: "Caterium-Erz",
      status: "verschollen in der Höhle",
    });

    const storedEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "profile.updated"))
      .all();
    expect(storedEvents).toHaveLength(1);
    expect(storedEvents[0]).toMatchObject({
      type: "profile.updated",
      actorId: 3,
      subjectType: "profile",
      subjectId: 1,
      data: {
        slug: "tom",
        name: "Tom",
        personnelNumber: "IBSO-PN-0001",
        status: "verschollen in der Höhle",
      },
    });
  });

  it("lehnt ungültige Eingaben bei Akten-Änderungen mit 400 ab", async () => {
    const app = createTestApp();
    const { client, request } = await createAuthenticatedClient(app);

    const badClearance = await client.api.team.profiles[":slug"].$put({
      param: { slug: "grill" },
      json: {
        clearanceLevel: 6,
      },
    });
    expect(badClearance.status).toBe(400);
    expect(await badClearance.json()).toMatchObject({
      error: { code: "validation_error" },
    });

    const badStatus = await request("/api/team/profiles/grill", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "urlaub" }),
    });
    expect(badStatus.status).toBe(400);
    expect(await badStatus.json()).toMatchObject({
      error: { code: "validation_error" },
    });

    const badJson = await request("/api/team/profiles/grill", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: "{kaputt",
    });
    expect(badJson.status).toBe(400);
    expect(await badJson.json()).toMatchObject({
      error: { code: "invalid_input" },
    });

    const missing = await client.api.team.profiles[":slug"].$put({
      param: { slug: "unbekannt" },
      json: { title: "Test" },
    });
    expect(missing.status).toBe(404);
  });

  it("legt Akten und Personalnummern automatisch für neu eingestellte Profile an", async () => {
    database.db
      .insert(profiles)
      .values({
        slug: "ficsit",
        name: "Pionierin",
        photo: "/team/tom.jpg",
      })
      .run();

    const app = createTestApp();
    const { client } = await createAuthenticatedClient(app);
    const response = await client.api.team.profiles[":slug"].$get({
      param: { slug: "ficsit" },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      slug: "ficsit",
      personnelNumber: "IBSO-PN-0006",
      clearanceLevel: 1,
      status: "im Dienst",
    });
  });
});
