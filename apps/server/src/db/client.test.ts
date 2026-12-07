import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createTestDatabase } from "../../test/database.ts";
import { events, profiles, sessions } from "./schema.ts";
import { seedProfiles } from "./seed.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  database.sqlite.close();
});

it("migriert eine leere Datenbank mit allen drei Kern-Tabellen", () => {
  const { db } = database;
  expect(db.select().from(profiles).all()).toEqual([]);
  expect(db.select().from(sessions).all()).toEqual([]);
  expect(db.select().from(events).all()).toEqual([]);

  expect(() =>
    db.insert(events).values({ type: "norm.created", actorId: 1 }).run(),
  ).toThrow("FOREIGN KEY constraint failed");
});

it("legt wiederholt dieselben fünf festen Profile mit denselben IDs an", () => {
  const { db } = database;
  seedProfiles(db);
  const first = db.select().from(profiles).orderBy(profiles.id).all();
  seedProfiles(db);
  expect(db.select().from(profiles).orderBy(profiles.id).all()).toEqual(first);

  expect(
    first.map(({ slug, name, photo, isAdmin, isFun, canLogin, pinHash }) => [
      slug,
      name,
      photo,
      isAdmin,
      isFun,
      canLogin,
      pinHash,
    ]),
  ).toEqual([
    ["tom", "Tom", "/team/tom.jpg", false, false, true, null],
    ["grill", "Grill", "/team/grill.jpg", false, false, true, null],
    ["schlon", "Schlon", "/team/schlon.jpg", true, false, true, null],
    ["flxwdns", "FlxwDNS", "/team/flxwdns.jpg", false, false, true, null],
    [
      "rudolf",
      "Rudolf der Schneemann",
      "/team/rudolf.jpg",
      false,
      true,
      true,
      null,
    ],
  ]);
});

it("aktiviert ein bestehendes Rudolf-Profil und behält seine ID", () => {
  const { db, sqlite } = database;
  const [rudolf, employee] = db
    .insert(profiles)
    .values([
      {
        slug: "rudolf",
        name: "Rudolf der Schneemann",
        photo: "/team/rudolf.jpg",
        canLogin: false,
        isFun: true,
        pinMustChange: true,
      },
      {
        slug: "schlon",
        name: "Schlon",
        photo: "/team/schlon.jpg",
        isAdmin: true,
        pinMustChange: true,
      },
    ])
    .returning()
    .all();

  sqlite.exec(
    readFileSync(
      new URL("./migrations/0004_rudolf_spasskonto.sql", import.meta.url),
      "utf8",
    ),
  );
  expect(
    db.select().from(profiles).where(eq(profiles.slug, "rudolf")).get(),
  ).toEqual({ ...rudolf, canLogin: true, pinMustChange: false });
  expect(
    db.select().from(profiles).where(eq(profiles.slug, "schlon")).get(),
  ).toEqual(employee);
});
