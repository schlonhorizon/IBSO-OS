import { randomInt, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coinRules, resetAreas, resetConfirmation } from "@ibso/shared";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initializeDatabase } from "../db/client.ts";
import { profileSkins, profiles } from "../db/schema.ts";
import { createApp } from "./app.ts";
import { hashPin } from "./auth/pins.ts";

let dir: string;
let database: ReturnType<typeof initializeDatabase>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ibso-reset-"));
  database = initializeDatabase(dir);
  mkdirSync(join(dir, "media", "werke"), { recursive: true });
  writeFileSync(join(dir, "media", "werke", "titel-1.png"), "bild");
  app = createApp({ db: database.db, sessionSecret: randomUUID() });
  database.sqlite.exec(`
    INSERT INTO ledger (profile_id, actor_id, amount, kind, memo) VALUES (1,1,7,'adjustment','Probe');
    INSERT INTO ledger (profile_id, actor_id, amount, kind, memo) VALUES (1,1,-2,'purchase','Konfetti');
    INSERT INTO ledger (profile_id, actor_id, amount, kind, memo) VALUES (1,1,-3,'purchase','Tafel S');
    INSERT INTO ledger (profile_id, actor_id, amount, kind, memo) VALUES (1,1,-1,'purchase','Krankmeldung');
    INSERT INTO ledger (profile_id, actor_id, amount, kind, memo) VALUES (1,1,-4,'purchase','Schneefall');
    INSERT INTO inventory (profile_id, item_id, ledger_id, active, login_effect_mode) VALUES (1,'snowfall',5,1,'permanent');
    INSERT INTO sessions (id,profile_id,expires_at) VALUES ('reset-probe',1,'2099-01-01T00:00:00.000Z');
    INSERT INTO coin_login_effect_claims (session_id) VALUES ('reset-probe');
    INSERT INTO inventory (profile_id, item_id, ledger_id, used_at) VALUES (1,'confetti',2,'2026-12-08T10:00:00.000Z');
    INSERT INTO inventory (profile_id, item_id, ledger_id, active, text, personalization, expires_at) VALUES (1,'tafel-s',3,1,'Hallo Baustelle','{"color":"blueprint","pattern":"grid","icon":"rocket"}','2099-01-01T00:00:00.000Z');
    INSERT INTO inventory (profile_id, item_id, ledger_id, personalization) VALUES (1,'sick-note',4,'{"reason":"Kaffee-Engpass"}');
    INSERT INTO coin_visibility VALUES (1,100,50);
    INSERT INTO posts (author_id, body) VALUES (1,'Beitrag');
    INSERT INTO posts (author_id, parent_id, body) VALUES (1,1,'Antwort');
    INSERT INTO reactions (post_id,profile_id,type) VALUES (1,1,'like');
    INSERT INTO mentions (post_id,profile_id) VALUES (2,1);
    INSERT INTO werke (name, status, image_file, image_type, power_generation_mw) VALUES ('Betonwerk','in_betrieb','titel-1.png','image/png',300);
    INSERT INTO werke (name, status) VALUES ('Stahlwerk','geplant');
    INSERT INTO werk_positions (werk_id, kind, product, rate_per_min, reserve_per_min) VALUES (1,'output','Desc_Cement_C',480,200);
    INSERT INTO werk_deliveries (from_werk_id, to_werk_id, product, rate_per_min) VALUES (1,2,'Desc_Cement_C',160);
    INSERT INTO profile_skins (profile_id, skin_id) VALUES (1,'pruefstand');
    UPDATE profiles SET skin='pruefstand' WHERE id=1;
    INSERT INTO groups VALUES (1,'Hauptgruppe');
    INSERT INTO norms (number,series_code,title) VALUES (1001,1000,'Testnorm');
    UPDATE profile_details SET bio='Akte' WHERE profile_id=1;
  `);
});
afterEach(() => {
  database.sqlite.close();
  rmSync(dir, { recursive: true, force: true });
});

async function login(slug: string, pinMustChange = false) {
  const pin = randomInt(10000).toString().padStart(4, "0");
  database.db
    .update(profiles)
    .set({ pinHash: await hashPin(pin), pinMustChange })
    .where(eq(profiles.slug, slug))
    .run();
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin }),
  });
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

function reset(cookie: string, area: string, confirmation?: string) {
  return app.request("/api/auth/admin/reset", {
    method: "POST",
    headers: { cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ area, confirmation }),
  });
}

const coinTables = [
  "ledger",
  "inventory",
  "coin_visibility",
  "coin_login_effect_claims",
];
const feedTables = ["posts", "reactions", "mentions"];
const normTables = ["norms", "series", "groups"];
const werkeTables = ["werke", "werk_positions", "werk_deliveries"];
const skinTables = ["profile_skins"];
const tables = [
  ...coinTables,
  ...skinTables,
  ...feedTables,
  ...normTables,
  ...werkeTables,
  "profiles",
  "profile_details",
  "shop_items",
  "normen_meta",
  "events",
];
function snapshot(db: Database.Database) {
  return Object.fromEntries(
    tables.map((table) => [
      table,
      db.prepare(`select * from ${table} order by rowid`).all(),
    ]),
  );
}

it("verweigert den Zugriff ohne Admin-Sitzung mit eigener PIN", async () => {
  for (const cookie of ["", await login("tom"), await login("schlon", true)]) {
    expect((await reset(cookie, "all", resetConfirmation("all"))).status).toBe(
      403,
    );
  }
  expect(existsSync(join(dir, "backups"))).toBe(false);
});

it("verlangt Bereich und passendes Bestätigungswort vor der Sicherung", async () => {
  const cookie = await login("schlon");
  const original = snapshot(database.sqlite);
  for (const [area, word] of [
    ["all"],
    ["all", ""],
    ["norms", resetConfirmation("all")],
    ["unknown", resetConfirmation("all")],
  ]) {
    expect((await reset(cookie, area, word)).status).toBe(400);
  }
  expect(snapshot(database.sqlite)).toEqual(original);
  expect(existsSync(join(dir, "backups"))).toBe(false);
});

it.each(resetAreas)(
  "sichert die Datenbank und leert ausschließlich den Bereich %s",
  async (area) => {
    const cookie = await login("schlon");
    const original = snapshot(database.sqlite);
    const response = await reset(cookie, area, resetConfirmation(area));
    expect(response.status).toBe(200);
    const { backupPath } = await response.json();
    const backup = new Database(backupPath, {
      readonly: true,
      fileMustExist: true,
    });
    try {
      expect(snapshot(backup)).toEqual(original);
    } finally {
      backup.close();
    }
    const current = snapshot(database.sqlite);
    const cleared = [
      ...(area === "coins" || area === "all" ? coinTables : []),
      ...(area === "feed" || area === "all" ? feedTables : []),
      ...(area === "norms" ? normTables : []),
      ...(area === "werke" || area === "all" ? werkeTables : []),
      ...(area === "all" ? skinTables : []),
    ];
    const withoutSkin = (rows: unknown[]) =>
      rows.map((row) => ({ ...(row as object), skin: undefined }));
    expect(withoutSkin(current.profiles)).toEqual(
      withoutSkin(original.profiles),
    );
    for (const table of tables.filter(
      (t) => t !== "events" && t !== "profiles",
    )) {
      expect(current[table], table).toEqual(
        cleared.includes(table) ? [] : original[table],
      );
    }
    const skins = database.db
      .select({ id: profiles.id, skin: profiles.skin })
      .from(profiles)
      .all();
    expect(skins.find(({ id }) => id === 1)?.skin).toBe(
      area === "all" ? "standard" : "pruefstand",
    );
    expect(database.db.select().from(profileSkins).all()).toHaveLength(
      area === "all" ? 0 : 1,
    );
    const actor = database.db
      .select()
      .from(profiles)
      .where(eq(profiles.slug, "schlon"))
      .get();
    expect(current.events).toEqual([
      ...original.events,
      expect.objectContaining({
        type: "admin.reset_requested",
        actor_id: actor?.id,
        created_at: expect.any(String),
        data: JSON.stringify({ area, backupPath }),
      }),
    ]);
    if (cleared.includes("ledger")) {
      const account = await app.request("/api/coins/profiles/tom", {
        headers: { cookie },
      });
      expect(account.status).toBe(200);
      expect(await account.json()).toMatchObject({
        balance: coinRules.startingBalance,
        statement: [],
        inventory: [],
      });

      const ownAccount = await app.request("/api/coins/profiles/schlon", {
        headers: { cookie },
      });
      expect(ownAccount.status).toBe(200);
      expect(await ownAccount.json()).toMatchObject({
        balance: coinRules.startingBalance,
        statement: [],
        inventory: [],
        duty: { session: 0, total: 0, today: 0 },
      });

      const effect = await app.request("/api/coins/login-effect/claim", {
        method: "POST",
        headers: { cookie },
      });
      expect(effect.status).toBe(200);
      expect(await effect.json()).toEqual({ effectId: null });

      const board = await app.request("/api/coins/board", {
        headers: { cookie },
      });
      expect(board.status).toBe(200);
      const boardJson = await board.json();
      expect(boardJson.spotlights).toEqual([]);
      expect(boardJson.cosmetics).toEqual([]);
      expect(
        boardJson.ranking.every(
          (entry: { earned: number }) => entry.earned === 0,
        ),
      ).toBe(true);
    }
    // Die Titelbilder gehören zum Werksregister und gehen mit ihm.
    expect(existsSync(join(dir, "media", "werke", "titel-1.png"))).toBe(
      !(area === "werke" || area === "all"),
    );
    if (cleared.includes("posts")) {
      const feed = await app.request("/api/feed/posts", {
        headers: { cookie },
      });
      expect(feed.status).toBe(200);
      expect(await feed.json()).toMatchObject({ threads: [] });
    }
  },
);

it.each(["backup", "subscription"])(
  "bricht ohne Teillöschung ab bei Fehler in %s",
  async (failure) => {
    const cookie = await login("schlon");
    if (failure === "backup") writeFileSync(join(dir, "backups"), "belegt");
    else
      database.sqlite.exec(
        "CREATE TRIGGER stop_reset BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'abbruch'); END;",
      );
    const original = snapshot(database.sqlite);
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(
        (await reset(cookie, "all", resetConfirmation("all"))).status,
      ).toBe(500);
    } finally {
      logger.mockRestore();
    }
    expect(snapshot(database.sqlite)).toEqual(original);
  },
);

it("behält Werke und Titelbilder, wenn die Reset-Transaktion nach dem Werksregister scheitert", async () => {
  const cookie = await login("schlon");
  // resetSkins läuft nach allen Modulen und bricht hier ab.
  database.sqlite.exec(
    "CREATE TRIGGER stop_skins BEFORE DELETE ON profile_skins BEGIN SELECT RAISE(ABORT,'abbruch'); END;",
  );
  const original = snapshot(database.sqlite);
  const logger = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect((await reset(cookie, "all", resetConfirmation("all"))).status).toBe(
      500,
    );
  } finally {
    logger.mockRestore();
  }
  await Promise.resolve();
  expect(snapshot(database.sqlite)).toEqual(original);
  expect(existsSync(join(dir, "media", "werke", "titel-1.png"))).toBe(true);
});
