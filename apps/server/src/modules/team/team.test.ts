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
import { createEventEmitter } from "../../core/events.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { router as teamRouter } from "./routes.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
});

afterEach(() => {
  database.sqlite.close();
});

function createClient() {
  const app = createApp({ db: database.db });
  const client = hc<AppType>("http://localhost", {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
      app.request(input, init),
  });
  return { app, client };
}

function createAuthenticatedTeamApp(sessionProfileId: number) {
  const emit = createEventEmitter(database.db);
  return new Hono<AppEnv>()
    .use("/api/*", async (c, next) => {
      c.set("db", database.db);
      c.set("emit", emit);
      c.set("profile", { id: sessionProfileId });
      await next();
    })
    .route("/api/team", teamRouter);
}

describe("Team-API (/api/team)", () => {
  it("liefert alle Mitarbeiter mit automatischer Personalnummer und Rudolf als Spaßmitarbeiter", async () => {
    const { client } = createClient();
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
    const { client } = createClient();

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
    const app = createAuthenticatedTeamApp(3);

    const response = await app.request("/api/team/profiles/tom", {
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

  it("schreibt ohne Sitzung kein stellvertretendes Ereignis für Zielperson oder Client-actorId", async () => {
    const { app } = createClient();

    const response = await app.request("/api/team/profiles/rudolf", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Schneebeauftragter",
        actorId: 5,
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      slug: "rudolf",
      title: "Schneebeauftragter",
    });

    const storedEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "profile.updated"))
      .all();
    expect(storedEvents).toHaveLength(0);
  });

  it("lehnt ungültige Eingaben bei Akten-Änderungen mit 400 ab", async () => {
    const { app, client } = createClient();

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

    const badStatus = await app.request("/api/team/profiles/grill", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "urlaub" }),
    });
    expect(badStatus.status).toBe(400);
    expect(await badStatus.json()).toMatchObject({
      error: { code: "validation_error" },
    });

    const badJson = await app.request("/api/team/profiles/grill", {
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

    const { client } = createClient();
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
