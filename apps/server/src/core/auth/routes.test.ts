import { randomInt, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { events, profiles, sessions } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { createApp } from "../app.ts";
import { setStartPin } from "./pins.ts";

let database: ReturnType<typeof createTestDatabase>;
let app: ReturnType<typeof createApp>;
const authRoot = "/api/auth";
const startPin = randomInt(10000).toString().padStart(4, "0");
const personalPin = ((Number(startPin) + 1) % 10000)
  .toString()
  .padStart(4, "0");

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
  app = createApp({ db: database.db, sessionSecret: randomUUID() });
});

afterEach(() => {
  vi.restoreAllMocks();
  database.sqlite.close();
});

function post(path: string, body?: unknown, cookie?: string) {
  return app.request(`${authRoot}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function signIn(slug: string, pin = startPin) {
  return post("/login", { slug, pin });
}

function getCookie(response: Response) {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

async function setupSession(slug: string) {
  await setStartPin(database.db, slug, startPin);
  const response = await signIn(slug);
  expect(response.status).toBe(200);
  const cookie = getCookie(response);
  expect((await post("/pin", { pin: personalPin }, cookie)).status).toBe(200);
  return cookie;
}

it("liefert nur Anmeldeprofile ohne Sicherheitsdaten und schützt private Routen", async () => {
  const list = await app.request(`${authRoot}/profiles`);
  expect(list.status).toBe(200);
  expect(list.headers.get("cache-control")).toBe("no-store");
  expect(await list.json()).toEqual({
    profiles: [
      {
        slug: "flxwdns",
        name: "FlxwDNS",
        photo: "/team/flxwdns.jpg",
        skin: "standard",
      },
      {
        slug: "grill",
        name: "Grill",
        photo: "/team/grill.jpg",
        skin: "standard",
      },
      {
        slug: "schlon",
        name: "Schlon",
        photo: "/team/schlon.jpg",
        skin: "standard",
      },
      { slug: "tom", name: "Tom", photo: "/team/tom.jpg", skin: "standard" },
      {
        slug: "rudolf",
        name: "Rudolf der Schneemann",
        photo: "/team/rudolf.jpg",
        skin: "standard",
      },
    ],
  });
  const session = await app.request(`${authRoot}/me`);
  expect(session.status).toBe(200);
  expect(await session.json()).toEqual({ authenticated: false });
  expect((await post("/logout")).status).toBe(403);
  expect((await post("/pin", { pin: personalPin })).status).toBe(403);
  expect((await post("/admin/profiles", {})).status).toBe(403);
  expect((await signIn("rudolf")).status).toBe(403);
  expect((await signIn("unbekannt")).status).toBe(403);
  expect(
    database.db
      .select()
      .from(events)
      .where(eq(events.type, "auth.failed"))
      .all()
      .map(({ actorId }) => actorId),
  ).toEqual([expect.any(Number), null]);
});

it("sperrt nach fünf Fehlversuchen und lässt nach exakt fünf Minuten wieder anmelden", async () => {
  await setStartPin(database.db, "tom", startPin);
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  for (let attempt = 0; attempt < 4; attempt++) {
    expect((await signIn("tom", personalPin)).status).toBe(403);
  }
  const fifth = await signIn("tom", personalPin);
  expect(fifth.status).toBe(423);
  expect(await fifth.json()).toMatchObject({
    lockedUntil: new Date(now + 300_000).toISOString(),
  });
  clock.mockReturnValue(now + 299_999);
  expect((await signIn("tom")).status).toBe(423);
  clock.mockReturnValue(now + 300_000);
  expect((await signIn("tom")).status).toBe(200);
  expect(
    database.db
      .select({ type: events.type })
      .from(events)
      .all()
      .map(({ type }) => type),
  ).toEqual([
    "auth.failed",
    "auth.failed",
    "auth.failed",
    "auth.failed",
    "auth.failed",
    "auth.failed",
    "session.started",
  ]);
});

it("sperrt nach fünf falschen aktuellen PINs und widerruft alle Sitzungen des Profils", async () => {
  const cookie = await setupSession("tom");
  const secondCookie = getCookie(await signIn("tom", personalPin));
  expect(secondCookie).toMatch(/^ibso_session=.+/);
  expect(secondCookie).not.toBe(cookie);
  expect(database.db.select().from(sessions).all()).toHaveLength(2);
  const wrongPin = { pin: startPin, currentPin: startPin };
  const failures = await Promise.all(
    Array.from({ length: 4 }, () => post("/pin", wrongPin, cookie)),
  );
  expect(failures.map(({ status }) => status)).toEqual([403, 403, 403, 403]);

  // The fifth request also qualifies for session renewal.
  const now = Date.now() + 3_600_000;
  vi.spyOn(Date, "now").mockReturnValue(now);
  const fifth = await post("/pin", wrongPin, cookie);
  expect(fifth.status).toBe(423);
  expect(await fifth.json()).toMatchObject({
    error: { code: "profile_locked" },
    lockedUntil: new Date(now + 300_000).toISOString(),
  });
  expect(fifth.headers.getSetCookie()).toEqual([
    expect.stringContaining("ibso_session=; Max-Age=0"),
  ]);
  expect(database.db.select().from(sessions).all()).toEqual([]);
  expect(
    (await post("/pin", { pin: startPin, currentPin: personalPin }, cookie))
      .status,
  ).toBe(403);
  const revoked = await app.request(`${authRoot}/me`, {
    headers: { cookie: secondCookie },
  });
  expect(revoked.status).toBe(200);
  expect(await revoked.json()).toEqual({ authenticated: false });
  expect((await signIn("tom", personalPin)).status).toBe(423);
});

it("zählt Login und PIN-Wechsel zusammen und setzt den Zähler beim PIN-Wechsel zurück", async () => {
  const cookie = await setupSession("tom");
  for (let attempt = 0; attempt < 3; attempt++) {
    expect((await signIn("tom")).status).toBe(403);
  }
  expect(
    (await post("/pin", { pin: startPin, currentPin: startPin }, cookie))
      .status,
  ).toBe(403);

  const readLock = () =>
    database.db
      .select({
        failedAttempts: profiles.failedAttempts,
        lockedUntil: profiles.lockedUntil,
      })
      .from(profiles)
      .where(eq(profiles.slug, "tom"))
      .get();
  expect(readLock()).toEqual({ failedAttempts: 4, lockedUntil: null });
  expect(
    (await post("/pin", { pin: startPin, currentPin: personalPin }, cookie))
      .status,
  ).toBe(200);
  expect(readLock()).toEqual({ failedAttempts: 0, lockedUntil: null });
  expect(
    (await app.request(`${authRoot}/me`, { headers: { cookie } })).status,
  ).toBe(200);
});

it("weist zu große JSON-Anfragen vor der Auth-Validierung ab", async () => {
  const admin = await setupSession("schlon");
  const body = { padding: "x".repeat(16 * 1024) };
  for (const [path, cookie] of [
    ["/login", undefined],
    ["/pin", admin],
    ["/admin/profiles/tom/reset-pin", admin],
    ["/admin/profiles/tom/unlock", admin],
  ] as const) {
    const response = await post(path, body, cookie);
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({
      error: { code: "body_too_large" },
    });
  }
});

it("erzwingt den PIN-Wechsel, verlängert aktive Sitzungen und löscht sie beim Abmelden", async () => {
  await setStartPin(database.db, "schlon", startPin);
  const signedIn = await signIn("schlon");
  expect(signedIn.status).toBe(200);
  expect(signedIn.headers.get("set-cookie")).toMatch(
    /ibso_session=.+; Max-Age=2592000; Path=\/; HttpOnly; Secure; SameSite=Lax/i,
  );
  const cookie = getCookie(signedIn);
  const headers = { cookie };
  const { profile } = await signedIn.json();
  expect(profile).toMatchObject({ slug: "schlon", pinMustChange: true });
  expect(profile).not.toHaveProperty("pinHash");
  expect(
    await (await app.request(`${authRoot}/me`, { headers })).json(),
  ).toEqual({ authenticated: true, profile });
  expect((await app.request("/api/ping", { headers })).status).toBe(403);
  expect(
    (await post("/admin/profiles/schlon/unlock", undefined, cookie)).status,
  ).toBe(403);
  expect((await post("/pin", { pin: startPin }, cookie)).status).toBe(400);
  const changed = await post("/pin", { pin: personalPin }, cookie);
  expect(changed.status).toBe(200);
  expect(await changed.json()).toMatchObject({
    profile: { pinMustChange: false },
  });
  expect((await signIn("schlon")).status).toBe(403);
  expect(
    (await app.request("/api/ping", { headers: { cookie: `${cookie}x` } }))
      .status,
  ).toBe(403);
  expect((await app.request("/api/ping", { headers })).status).toBe(200);

  const initial = database.db.select().from(sessions).get();
  vi.spyOn(Date, "now").mockReturnValue(
    Date.parse(initial?.lastSeenAt ?? "") + 86_400_000,
  );
  const resumed = await app.request(`${authRoot}/me`, { headers });
  expect(resumed.headers.get("set-cookie")).toContain("Max-Age=2592000");
  expect(database.db.select().from(sessions).get()?.expiresAt).toBe(
    new Date(Date.now() + 30 * 86_400_000).toISOString(),
  );

  const loggedOut = await post("/logout", undefined, cookie);
  expect(loggedOut.status).toBe(204);
  expect(loggedOut.headers.get("set-cookie")).toContain("Max-Age=0");
  const signedOut = await app.request(`${authRoot}/me`, { headers });
  expect(signedOut.status).toBe(200);
  expect(await signedOut.json()).toEqual({ authenticated: false });
  expect(database.db.select().from(sessions).all()).toEqual([]);
});

it("lässt Admins PINs zurücksetzen und Sperren aufheben, ohne alte Sitzungen zu übernehmen", async () => {
  const admin = await setupSession("schlon");
  const employee = await setupSession("tom");
  expect(
    (await post("/admin/profiles/tom/reset-pin", { pin: startPin }, employee))
      .status,
  ).toBe(403);
  expect(
    (await post("/admin/profiles/tom/unlock", undefined, employee)).status,
  ).toBe(403);
  database.db
    .update(profiles)
    .set({
      lockedUntil: new Date(Date.now() + 60_000).toISOString(),
      failedAttempts: 5,
    })
    .where(eq(profiles.slug, "tom"))
    .run();
  expect((await signIn("tom", personalPin)).status).toBe(423);
  expect(
    (await post("/admin/profiles/tom/unlock", undefined, admin)).status,
  ).toBe(204);
  expect((await signIn("tom", personalPin)).status).toBe(200);
  expect(
    (await post("/admin/profiles/tom/reset-pin", { pin: startPin }, admin))
      .status,
  ).toBe(200);
  expect(
    (
      await post(
        "/admin/profiles/unbekannt/reset-pin",
        { pin: startPin },
        admin,
      )
    ).status,
  ).toBe(404);
  const revoked = await app.request(`${authRoot}/me`, {
    headers: { cookie: employee },
  });
  expect(revoked.status).toBe(200);
  expect(await revoked.json()).toEqual({ authenticated: false });
  expect(await (await signIn("tom")).json()).toMatchObject({
    profile: { pinMustChange: true },
  });
});

it("erlaubt Rudolf die Anmeldung ohne Wechselpflicht und überlässt die PIN der Verwaltung", async () => {
  const admin = await setupSession("schlon");
  const resetPath = "/admin/profiles/rudolf/reset-pin";
  expect((await post(resetPath, { pin: startPin }, admin)).status).toBe(200);
  const response = await signIn("rudolf");
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    profile: { slug: "rudolf", pinMustChange: false, isAdmin: false },
  });
  const cookie = getCookie(response);
  expect((await app.request("/api/ping", { headers: { cookie } })).status).toBe(
    200,
  );

  expect(
    (await post("/pin", { pin: personalPin, currentPin: startPin }, cookie))
      .status,
  ).toBe(403);
  expect((await post(resetPath, { pin: personalPin }, cookie)).status).toBe(
    403,
  );
  expect((await signIn("rudolf", personalPin)).status).toBe(403);
  expect((await signIn("rudolf")).status).toBe(200);
  expect((await post(resetPath, { pin: personalPin }, admin)).status).toBe(200);
  const revoked = await app.request(`${authRoot}/me`, { headers: { cookie } });
  expect(revoked.status).toBe(200);
  expect(await revoked.json()).toEqual({ authenticated: false });
  expect((await signIn("rudolf")).status).toBe(403);
  expect((await signIn("rudolf", personalPin)).status).toBe(200);
});

it("sperrt nach fünf Fehlversuchen alle Rudolf-Sitzungen bis zur Entsperrung", async () => {
  const admin = await setupSession("schlon");
  await setStartPin(database.db, "rudolf", startPin);
  const cookies = [
    getCookie(await signIn("rudolf")),
    getCookie(await signIn("rudolf")),
  ];
  for (const cookie of cookies) {
    expect(cookie).toMatch(/^ibso_session=.+/);
  }
  expect(new Set(cookies).size).toBe(2);
  for (let attempt = 0; attempt < 4; attempt++) {
    expect((await signIn("rudolf", personalPin)).status).toBe(403);
  }
  expect((await signIn("rudolf", personalPin)).status).toBe(423);
  expect((await signIn("rudolf")).status).toBe(423);
  for (const cookie of cookies) {
    const revoked = await app.request(`${authRoot}/me`, {
      headers: { cookie },
    });
    expect(revoked.status).toBe(200);
    expect(await revoked.json()).toEqual({ authenticated: false });
  }
  expect(
    (await post("/admin/profiles/rudolf/unlock", undefined, admin)).status,
  ).toBe(204);
  expect((await signIn("rudolf")).status).toBe(200);
});

it("speichert das quadratische Profilfoto und liefert es zur Profilauswahl aus", async () => {
  const admin = await setupSession("schlon");
  const employee = await setupSession("tom");
  const name = "Neue Kollegin";
  const photo = (
    await sharp({
      create: { width: 600, height: 600, channels: 3, background: "orange" },
    })
      .jpeg()
      .toBuffer()
  ).toString("base64");
  expect(
    (await post("/admin/profiles", { name, pin: startPin, photo }, employee))
      .status,
  ).toBe(403);
  expect(
    (
      await post(
        "/admin/profiles",
        {
          name,
          pin: startPin,
          photo: Buffer.from("kein Foto").toString("base64"),
        },
        admin,
      )
    ).status,
  ).toBe(400);
  const created = await post(
    "/admin/profiles",
    { name, pin: startPin, photo },
    admin,
  );
  expect(created.status).toBe(201);
  const { profile } = await created.json();
  expect(profile.slug).toBe("neue-kollegin");
  const image = await app.request(profile.photo);
  expect(image.headers.get("content-type")).toBe("image/jpeg");
  expect(
    await sharp(Buffer.from(await image.arrayBuffer())).metadata(),
  ).toMatchObject({ width: 600, height: 600 });
  expect((await app.request(`${authRoot}/photos/unbekannt`)).status).toBe(404);
  expect(
    database.db
      .select()
      .from(events)
      .where(eq(events.type, "profile.created"))
      .get()?.subjectId,
  ).toBe(profile.id);
  expect(await (await signIn(profile.slug)).json()).toMatchObject({
    profile: { pinMustChange: true },
  });
});
