import { randomInt, randomUUID } from "node:crypto";
import {
  coinRules,
  defaultTafelDesign,
  type FeedPost,
  type FeedPostsResponse,
  type LoginEffectMode,
  skinProducts,
  tafelTextMaxLength,
  titleForEarned,
} from "@ibso/shared";
import { eq } from "drizzle-orm";
import { hc } from "hono/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { type AppType, createApp } from "../../core/app.ts";
import { setStartPin } from "../../core/auth/pins.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { seedCatalog } from "./catalog.ts";
import { inventory, ledger, shopItems } from "./schema.ts";
import {
  processPostTransfer,
  purchaseItem,
  readBoard,
  readShop,
  reportVisibility,
  updateSpotlightTafel,
} from "./service.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
  seedProfiles(database.db);
  seedCatalog(database.db);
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

  return { cookie, client, personalPin };
}

function profileId(slug: string): number {
  const row = database.db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.slug, slug))
    .get();
  if (!row) throw new Error(`Profil ${slug} fehlt.`);
  return row.id;
}

describe("Coins- und Shop-API (/api/coins)", () => {
  it("schützt alle Coins-Routen ohne Sitzung und vor Erst-PIN-Wechsel", async () => {
    const app = createTestApp();
    const unauthRoutes = [
      ["GET", "/api/coins/profiles/tom"],
      ["GET", "/api/coins/board"],
      ["GET", "/api/coins/shop"],
      ["POST", "/api/coins/shop/bronze", {}],
      ["POST", "/api/coins/inventory/1/equip"],
      [
        "PUT",
        "/api/coins/inventory/1/tafel",
        { text: "Test", design: defaultTafelDesign },
      ],
      ["POST", "/api/coins/profiles/grill/transfer", { amount: 5 }],
      [
        "POST",
        "/api/coins/profiles/grill/adjust",
        { amount: 10, memo: "Test" },
      ],
      ["POST", "/api/coins/visibility", { visible: true }],
      ["POST", "/api/coins/confetti"],
      ["PUT", "/api/coins/login-effect", { effectId: null }],
      ["PUT", "/api/coins/login-effect/enabled", { enabled: false }],
      ["POST", "/api/coins/login-effect/claim"],
    ] as const;

    for (const [method, path, body] of unauthRoutes) {
      const res = await app.request(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(await res.json()).toEqual({
        error: { code: "session_required", message: "Anmeldung erforderlich." },
      });
    }

    const { cookie } = await loginWithStartPin(app, "tom");
    const pendingRes = await app.request("/api/coins/shop", {
      headers: { cookie },
    });
    expect(pendingRes.status).toBe(403);
    expect(await pendingRes.json()).toEqual({
      error: {
        code: "pin_change_required",
        message: "Bitte zuerst eine eigene PIN festlegen.",
      },
    });
  });

  it("vergibt Coins beim Anlegen einer Norm und bei Antworten sowie Reaktionen im Feed", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    // 1. Norm anlegen -> +30 Coins und Titel-Aufstieg
    const seriesRes = await tom.client.api.normen.series.$post({
      json: { code: 1100, title: "Prüfreihe" },
    });
    expect(seriesRes.status).toBe(201);

    const normRes = await tom.client.api.normen.norms.$post({
      json: {
        seriesCode: 1100,
        title: "Münz-Prüfnorm",
        blueprintName: "BP-MUENZ",
        description: "Prüfung der automatischen Münzprämie.",
      },
    });
    expect(normRes.status).toBe(201);

    const accountAfterNorm = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    expect(accountAfterNorm.balance).toBe(coinRules.reward.norm);
    expect(accountAfterNorm.earned).toBe(coinRules.reward.norm);
    expect(accountAfterNorm.title).toBe("Geringverdiener");
    expect(accountAfterNorm.statement?.[0]?.memo).toContain("Norm angelegt");

    // 2. Feed-Beitrag von Tom, darauf Antwort + Reaktion von Grill (keine Selbstprämie)
    const postRes = await tom.client.api.feed.posts.$post({
      json: { body: "Neue Norm für alle fertig!" },
    });
    expect(postRes.status).toBe(201);
    const post = await postRes.json();
    if (!("id" in post)) throw new Error("Beitrag nicht erstellt");

    // Selbst-Reaktion und Selbst-Antwort bringen keine Coins
    await tom.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    await tom.client.api.feed.posts.$post({
      json: { body: "Nachtrag", parentId: post.id },
    });

    // Fremde Antwort (+3) und fremde Reaktion (+1, auch bei Umschalten nur einmal)
    const replyRes = await grill.client.api.feed.posts.$post({
      json: { body: "Sieht stark aus!", parentId: post.id },
    });
    expect(replyRes.status).toBe(201);

    await grill.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    await grill.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    await grill.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });

    const accountAfterFeed = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    const expected =
      coinRules.reward.norm +
      coinRules.reward.reply +
      coinRules.reward.reaction;
    expect(accountAfterFeed.balance).toBe(expected);
    expect(accountAfterFeed.earned).toBe(expected);
  });

  it("zählt Tafel-Dienstzeit serverseitig mit Tageslimit und meldet über /visibility", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const tomId = profileId("tom");

    // Route-Test
    const pulseRes = await tom.client.api.coins.visibility.$post({
      json: { visible: true },
    });
    expect(pulseRes.status).toBe(200);
    expect(await pulseRes.json()).toEqual({
      awarded: false,
      elapsed: 0,
      dailyLimitReached: false,
    });

    // Sichtbarkeit beendet setzt Zähler zurück
    const hideRes = await tom.client.api.coins.visibility.$post({
      json: { visible: false },
    });
    expect(hideRes.status).toBe(200);
    expect(await hideRes.json()).toEqual({
      awarded: false,
      elapsed: 0,
      dailyLimitReached: false,
    });

    // Server-Zählung über 120s -> 1 Coin, max. 12 Coins/Tag
    let now = Date.parse("2026-12-07T10:00:00.000Z");
    let awardedCount = 0;
    // 14 komplette 120-Sekunden-Zyklen simulieren (je 8 Pulse à 15s + Startpuls)
    reportVisibility(database.db, tomId, true, now);
    for (let i = 0; i < 14 * 8; i += 1) {
      now += coinRules.visibilityPulseMs;
      const result = reportVisibility(database.db, tomId, true, now);
      expect(result.elapsed).toBe(
        ((i + 1) * coinRules.visibilityPulseMs) % coinRules.tafelRewardMs,
      );
      expect(result.dailyLimitReached).toBe(
        i + 1 >= 8 * coinRules.tafelDailyLimit,
      );
      if (result.awarded) awardedCount += 1;
    }
    expect(awardedCount).toBe(coinRules.tafelDailyLimit);
    const account = await tom.client.api.coins.profiles[":slug"].$get({
      param: { slug: "tom" },
    });
    const { balance, statement } = await account.json();
    expect(statement?.map((entry) => entry.amount)).toEqual(
      Array(awardedCount).fill(coinRules.reward.tafel),
    );
    expect(balance).toBe(
      coinRules.startingBalance + awardedCount * coinRules.reward.tafel,
    );

    // Große Lücke (> visibilityMaxGapMs) setzt Zähler zurück
    now += coinRules.visibilityMaxGapMs + 5000;
    expect(reportVisibility(database.db, tomId, true, now)).toEqual({
      awarded: false,
      elapsed: 0,
      dailyLimitReached: true,
    });
  });

  it("summiert für das eigene Konto nur Dienstzeitbuchungen seit Anmeldung, heute und insgesamt", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const id = profileId("tom");
    for (const [kind, amount, createdAt] of [
      ["tafel", 1, "2020-01-01T00:00:00.000Z"],
      ["tafel", 1, new Date().toISOString()],
      ["norm", 30, new Date().toISOString()],
    ] as const) {
      database.db
        .insert(ledger)
        .values({
          profileId: id,
          actorId: id,
          kind,
          amount,
          createdAt,
          memo: "Test",
        })
        .run();
    }
    const response = await tom.client.api.coins.profiles[":slug"].$get({
      param: { slug: "tom" },
    });
    expect((await response.json()).duty).toEqual({
      session: 1,
      today: 1,
      total: 2,
    });
  });

  it.each(skinProducts)(
    "kauft $name einmalig und schaltet die Auswahl frei",
    async ({ id }) => {
      const app = createTestApp();
      const { client } = await createAuthenticatedClient(app);
      const tom = profileId("tom");
      const price = coinRules.prices[id];
      const buy = () =>
        client.api.coins.shop[":itemId"].$post({
          param: { itemId: id },
          json: {},
        });
      const choose = () => client.api.auth.skin.$put({ json: { skin: id } });

      expect((await choose()).status).toBe(403);
      expect((await buy()).status).toBe(409);
      expect(
        (await (await client.api.auth.skins.$get()).json()).unlocked,
      ).toEqual(["standard"]);
      database.db
        .insert(ledger)
        .values({
          profileId: tom,
          actorId: tom,
          kind: "adjustment",
          amount: price * 2,
          memo: "Testguthaben",
        })
        .run();

      const results = await Promise.all([buy(), buy()]);
      results.sort((first, second) => first.status - second.status);
      expect(results.map((result) => result.status)).toEqual([201, 409]);
      expect(await results[1]?.json()).toMatchObject({
        error: { code: "item_owned" },
      });
      expect(readShop(database.db, tom)).toMatchObject({
        balance: price,
        items: expect.arrayContaining([
          expect.objectContaining({ id, price, owned: true }),
        ]),
      });
      expect(database.db.select().from(inventory).all()).toHaveLength(1);
      expect(await (await client.api.auth.skins.$get()).json()).toEqual({
        selected: "standard",
        unlocked: ["standard", id],
      });
      expect((await choose()).status).toBe(200);
      const loginProfiles = await (
        await app.request("/api/auth/profiles")
      ).json();
      expect(loginProfiles.profiles).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ slug: "tom", skin: id }),
          expect.objectContaining({ slug: "grill", skin: "standard" }),
        ]),
      );
    },
  );

  it("verhindert negative Käufe, bucht Käufe, rüstet Schmuck aus und unterstützt reine Daten-Artikel", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");

    // Ohne Guthaben kein Kauf möglich
    const brokeRes = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "bronze" },
      json: {},
    });
    expect(brokeRes.status).toBe(409);
    expect(await brokeRes.json()).toEqual({
      error: {
        code: "insufficient_coins",
        message: "Das Coin-Guthaben reicht dafür nicht aus.",
      },
    });
    expect(database.db.select().from(inventory).all()).toHaveLength(0);

    // Reinen Daten-Artikel ohne Code-Änderung in shop_items einfügen
    database.db
      .insert(shopItems)
      .values({
        id: "test-datenartikel",
        name: "Daten-Plakette",
        description: "Nur eine Zeile in der Tabelle.",
        price: 5,
        kind: "download",
        value: "pruefplakette.png",
      })
      .run();

    // Admin schreibt Coins gut
    const adjustRes = await schlon.client.api.coins.profiles[
      ":slug"
    ].adjust.$post({
      param: { slug: "tom" },
      json: { amount: 200, memo: "Startprämie" },
    });
    expect(adjustRes.status).toBe(200);

    // Shop enthält alle 18 Standardartikel + den Daten-Artikel und keine unerwünschten Artikel
    const shopRes = await tom.client.api.coins.shop.$get();
    expect(shopRes.status).toBe(200);
    const shopData = await shopRes.json();
    expect(shopData.balance).toBe(200);
    expect(shopData.items.some((i) => i.id === "test-datenartikel")).toBe(true);
    for (const forbidden of [
      "Beglaubigung",
      "Sondergenehmigung",
      "Abmahnung",
    ]) {
      expect(shopData.items.some((i) => i.name.includes(forbidden))).toBe(
        false,
      );
    }

    // Kauf des Daten-Artikels + Rahmen + Namensfarbe + Eigene Tafel
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "test-datenartikel" },
          json: {},
        })
      ).status,
    ).toBe(201);

    const bronzeBuy = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "bronze" },
      json: {},
    });
    expect(bronzeBuy.status).toBe(201);
    const bronzeEntry = await bronzeBuy.json();
    if (!("id" in bronzeEntry)) throw new Error("Inventar-ID fehlt");

    // Doppelkauf abgelehnt
    const dupBuy = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "bronze" },
      json: {},
    });
    expect(dupBuy.status).toBe(409);

    // Namensfarbe kaufen
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "name-orange" },
          json: {},
        })
      ).status,
    ).toBe(201);

    // Spotlight ohne Text -> 400
    const badSpotlight = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "spotlight" },
      json: {},
    });
    expect(badSpotlight.status).toBe(400);

    // Spotlight mit Text -> 201 und sichtbar auf /board
    const okSpotlight = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "spotlight" },
      json: { text: "Alles nach IBSO 1101!" },
    });
    expect(okSpotlight.status).toBe(201);

    // Board prüft Rangliste, Spotlight & aktive Kosmetik
    const boardRes = await tom.client.api.coins.board.$get();
    expect(boardRes.status).toBe(200);
    const board = await boardRes.json();
    expect(board.spotlights).toHaveLength(1);
    expect(board.spotlights[0]?.text).toBe("Alles nach IBSO 1101!");
    expect(board.cosmetics).toEqual(
      expect.arrayContaining([
        { slug: "tom", kind: "frame", value: "bronze" },
        { slug: "tom", kind: "name-color", value: "orange" },
      ]),
    );

    // Rahmen ablegen über /inventory/:id/equip
    const unequipRes = await tom.client.api.coins.inventory[":id"].equip.$post({
      param: { id: String(bronzeEntry.id) },
    });
    expect(unequipRes.status).toBe(200);
    expect(await unequipRes.json()).toEqual({ active: false });

    const invalidEquip = await tom.client.api.coins.inventory[
      ":id"
    ].equip.$post({ param: { id: "abc" } });
    expect(invalidEquip.status).toBe(400);
  });

  it("überweist Coins transaktional, erlaubt Admin-Buchungen mit Vermerk und prüft Konfetti beim nächsten Login", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");

    // Nicht-Admin darf nicht anpassen
    const forbiddenAdjust = await tom.client.api.coins.profiles[
      ":slug"
    ].adjust.$post({
      param: { slug: "grill" },
      json: { amount: 10, memo: "Unbefugt" },
    });
    expect(forbiddenAdjust.status).toBe(403);

    // Admin bucht +50 und zieht -10 mit Vermerk ab
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: 50, memo: "Sonderleistung" },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: -10, memo: "Kaffeekasse" },
        })
      ).status,
    ).toBe(200);

    // Überweisung Tom -> Grill (15 Coins)
    const selfTransfer = await tom.client.api.coins.profiles[
      ":slug"
    ].transfer.$post({
      param: { slug: "tom" },
      json: { amount: 5 },
    });
    expect(selfTransfer.status).toBe(400);

    const transferRes = await tom.client.api.coins.profiles[
      ":slug"
    ].transfer.$post({
      param: { slug: "grill" },
      json: { amount: 15 },
    });
    expect(transferRes.status).toBe(200);

    const tomAcc = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    const grillAccAsTom = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "grill" },
      })
    ).json();
    const grillAccAsAdmin = await (
      await schlon.client.api.coins.profiles[":slug"].$get({
        param: { slug: "grill" },
      })
    ).json();

    expect(tomAcc.balance).toBe(25);
    expect(grillAccAsTom.balance).toBe(15);
    expect(grillAccAsTom.statement).toBeNull();
    expect(grillAccAsAdmin.statement?.[0]?.memo).toContain(
      "Überweisung von Tom",
    );
    expect(
      tomAcc.statement?.some((row) => row.memo === "Schlon · Kaffeekasse"),
    ).toBe(true);

    // Konfetti kaufen -> löst NICHT in der aktuellen Sitzung aus, sondern erst nach neuem Login
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "confetti" },
          json: {},
        })
      ).status,
    ).toBe(201);

    const sameSessionConfetti = await (
      await tom.client.api.coins.confetti.$post()
    ).json();
    expect(sameSessionConfetti).toEqual({ confetti: false });

    // Neu anmelden (neue Sitzung mit createdAt >= purchasedAt)
    const relogin = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: "tom", pin: tom.personalPin }),
    });
    expect(relogin.status).toBe(200);
    const newCookie = relogin.headers.get("set-cookie")?.split(";")[0] ?? "";

    const nextLoginConfetti = await app.request("/api/coins/confetti", {
      method: "POST",
      headers: { cookie: newCookie },
    });
    expect(nextLoginConfetti.status).toBe(200);
    expect(await nextLoginConfetti.json()).toEqual({ confetti: true });

    // Einmalig: zweiter Aufruf liefert false
    const secondCall = await app.request("/api/coins/confetti", {
      method: "POST",
      headers: { cookie: newCookie },
    });
    expect(await secondCall.json()).toEqual({ confetti: false });
    expect(database.db.select().from(ledger).all().length).toBeGreaterThan(0);
  });

  it("verbucht beide Kaufarten getrennt und verbraucht pro Anmeldung höchstens einen Einmalartikel", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app);
    const grill = await createAuthenticatedClient(app, "grill");
    const coins = tom.client.api.coins;
    const effect = coins["login-effect"];
    const prices = coinRules.prices.loginEffect;
    const profile = profileId("tom");
    database.db
      .insert(ledger)
      .values({
        profileId: profile,
        actorId: profile,
        kind: "adjustment",
        amount: 2 * prices.permanent + 2 * prices.once,
        memo: "Prüfguthaben",
      })
      .run();

    const buy = (itemId: string, loginEffectMode: LoginEffectMode) =>
      coins.shop[":itemId"].$post({
        param: { itemId },
        json: { loginEffectMode },
      });
    expect((await buy("fireworks", "once")).status).toBe(201);
    expect(
      (await effect.$put({ json: { effectId: "fireworks" } })).status,
    ).toBe(404);
    expect((await effect.$put({ json: { effectId: "snowfall" } })).status).toBe(
      404,
    );
    expect((await buy("fireworks", "permanent")).status).toBe(201);
    expect((await buy("fireworks", "permanent")).status).toBe(409);
    expect((await buy("confetti", "once")).status).toBe(201);
    expect((await buy("snowfall", "permanent")).status).toBe(201);

    const shop = await (await coins.shop.$get()).json();
    expect(shop.balance).toBe(0);
    expect(shop.items.find(({ id }) => id === "fireworks")).toMatchObject({
      owned: true,
      ownsPermanentEffect: true,
    });
    const purchases = database.db
      .select({ amount: ledger.amount })
      .from(ledger)
      .where(eq(ledger.kind, "purchase"))
      .all();
    expect(purchases.map(({ amount }) => amount)).toEqual([
      -prices.once,
      -prices.permanent,
      -prices.once,
      -prices.permanent,
    ]);

    expect(
      (
        await grill.client.api.coins["login-effect"].$put({
          json: { effectId: "fireworks" },
        })
      ).status,
    ).toBe(404);
    const select = await effect.$put({ json: { effectId: "fireworks" } });
    expect(select.status).toBe(200);
    expect(await select.json()).toEqual({ effectId: "fireworks" });
    expect(await (await effect.claim.$post()).json()).toEqual({
      effectId: null,
      mode: null,
    });

    async function nextLoginCookie() {
      const login = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "tom", pin: tom.personalPin }),
      });
      expect(login.status).toBe(200);
      return login.headers.get("set-cookie")?.split(";")[0] ?? "";
    }
    const claim = async (cookie: string) => {
      const response = await app.request("/api/coins/login-effect/claim", {
        method: "POST",
        headers: { cookie },
      });
      expect(response.status).toBe(200);
      return response.json();
    };
    const nextCookie = await nextLoginCookie();
    const concurrent = await Promise.all([
      claim(nextCookie),
      claim(nextCookie),
    ]);
    expect(concurrent).toContainEqual({ effectId: "fireworks", mode: "once" });
    expect(concurrent).toContainEqual({ effectId: null, mode: null });
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: "confetti",
      mode: "once",
    });
    for (let i = 0; i < 2; i++) {
      expect(await claim(await nextLoginCookie())).toEqual({
        effectId: "fireworks",
        mode: "permanent",
      });
    }

    expect((await effect.$put({ json: { effectId: "snowfall" } })).status).toBe(
      200,
    );
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: "snowfall",
      mode: "permanent",
    });
    expect((await effect.$put({ json: { effectId: null } })).status).toBe(200);
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: null,
      mode: null,
    });

    const entries = database.db.select().from(inventory).all();
    expect(
      entries
        .filter((entry) => entry.usedAt)
        .map(({ loginEffectMode }) => loginEffectMode),
    ).toEqual(["once", "once"]);
    expect(entries.filter((entry) => entry.active)).toEqual([]);
  });

  it("speichert den Login-Effekt-Schalter pro Profil und unterdrückt nur dauerhafte Effekte", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app);
    const grill = await createAuthenticatedClient(app, "grill");
    const coins = tom.client.api.coins;
    const prices = coinRules.prices.loginEffect;
    const profile = profileId("tom");
    database.db
      .insert(ledger)
      .values({
        profileId: profile,
        actorId: profile,
        kind: "adjustment",
        amount: prices.permanent + 2 * prices.once,
        memo: "Prüfguthaben",
      })
      .run();
    const buy = (itemId: string, loginEffectMode: LoginEffectMode) =>
      coins.shop[":itemId"].$post({
        param: { itemId },
        json: { loginEffectMode },
      });
    expect((await buy("snowfall", "permanent")).status).toBe(201);
    expect(
      (await coins["login-effect"].$put({ json: { effectId: "snowfall" } }))
        .status,
    ).toBe(200);

    const account = async (client: typeof tom, slug = "tom") =>
      (
        await client.client.api.coins.profiles[":slug"].$get({
          param: { slug },
        })
      ).json();
    const ledgerCount = () => database.db.select().from(ledger).all().length;

    // Standard: an; fremde Profile sehen die Einstellung nicht.
    expect((await account(tom)).loginEffectEnabled).toBe(true);
    expect((await account(grill, "tom")).loginEffectEnabled).toBeNull();

    // Ungültige Eingabe wird abgelehnt.
    const invalid = await app.request("/api/coins/login-effect/enabled", {
      method: "PUT",
      headers: { "Content-Type": "application/json", cookie: tom.cookie },
      body: JSON.stringify({ enabled: "nein" }),
    });
    expect(invalid.status).toBe(400);
    expect((await account(tom)).loginEffectEnabled).toBe(true);

    async function nextLoginCookie() {
      const login = await app.request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: "tom", pin: tom.personalPin }),
      });
      expect(login.status).toBe(200);
      return login.headers.get("set-cookie")?.split(";")[0] ?? "";
    }
    const claim = async (cookie: string) => {
      const response = await app.request("/api/coins/login-effect/claim", {
        method: "POST",
        headers: { cookie },
      });
      expect(response.status).toBe(200);
      return response.json();
    };

    // Abschalten: nichts verfällt, nichts kostet Coins, nur dauerhafte Effekte entfallen.
    const ledgerBefore = ledgerCount();
    const off = await coins["login-effect"].enabled.$put({
      json: { enabled: false },
    });
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({ enabled: false });
    expect(ledgerCount()).toBe(ledgerBefore);
    expect((await account(tom)).loginEffectEnabled).toBe(false);
    expect((await account(grill, "grill")).loginEffectEnabled).toBe(true);
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: null,
      mode: null,
    });

    // Einmalige Effekte zählen weiter, auch bei ausgeschaltetem Schalter.
    expect((await buy("confetti", "once")).status).toBe(201);
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: "confetti",
      mode: "once",
    });
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: null,
      mode: null,
    });
    const active = database.db.select().from(inventory).all();
    expect(active.some((entry) => entry.active && !entry.usedAt)).toBe(true);

    // Wieder einschalten: der dauerhafte Effekt läuft weiter, auf jedem Gerät.
    expect(
      (await coins["login-effect"].enabled.$put({ json: { enabled: true } }))
        .status,
    ).toBe(200);
    expect((await account(tom)).loginEffectEnabled).toBe(true);
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: "snowfall",
      mode: "permanent",
    });
    expect(await claim(await nextLoginCookie())).toEqual({
      effectId: "snowfall",
      mode: "permanent",
    });
  });

  it.each(["confetti", "altes-konfetti"])(
    "verwendet Altbestände ohne Kaufart weiter (%s)",
    async (itemId) => {
      const profile = profileId("tom");
      const purchasedAt = "2026-01-01T10:00:00.000Z";
      // Der reguläre Altartikel wird beim Start auf denselben Katalogschlüssel umgestellt.
      database.db
        .insert(shopItems)
        .values({
          id: itemId,
          name: "Konfetti",
          description: "Altartikel",
          price: coinRules.prices.loginEffect.once,
          kind: "confetti",
        })
        .onConflictDoUpdate({ target: shopItems.id, set: { kind: "confetti" } })
        .run();
      const purchase = database.db
        .insert(ledger)
        .values({
          profileId: profile,
          actorId: profile,
          amount: -coinRules.prices.loginEffect.once,
          kind: "purchase",
          memo: "Altbestand",
          createdAt: purchasedAt,
        })
        .returning({ id: ledger.id })
        .get();
      database.db
        .insert(inventory)
        .values({
          profileId: profile,
          itemId,
          ledgerId: purchase.id,
          purchasedAt,
        })
        .run();
      seedCatalog(database.db);
      const tom = await createAuthenticatedClient(createTestApp());
      const coins = tom.client.api.coins;
      const shop = await (await coins.shop.$get()).json();
      expect(shop.items.some(({ kind }) => kind === "confetti")).toBe(false);
      expect(shop.items.find(({ id }) => id === "confetti")).toMatchObject({
        owned: true,
        ownsPermanentEffect: false,
      });
      expect(
        (await coins["login-effect"].$put({ json: { effectId: "confetti" } }))
          .status,
      ).toBe(404);
      const response = await coins["login-effect"].claim.$post();
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        effectId: "confetti",
        mode: "once",
      });
      expect(await (await coins.confetti.$post()).json()).toEqual({
        confetti: false,
      });
      expect(database.db.select().from(inventory).get()?.usedAt).not.toBeNull();
    },
  );

  it("überweist Coins per Feed-Beitrag und Antwort und zeigt die Gutschrift im Kontoauszug", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    const tomBefore = (
      await (
        await tom.client.api.coins.profiles[":slug"].$get({
          param: { slug: "tom" },
        })
      ).json()
    ).balance;
    const grillBefore = (
      await (
        await grill.client.api.coins.profiles[":slug"].$get({
          param: { slug: "grill" },
        })
      ).json()
    ).balance;

    // Startguthaben für Tom sicherstellen
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: 50, memo: "Testguthaben" },
        })
      ).status,
    ).toBe(200);

    // 1. Beitrag mit Überweisung
    const postRes = await tom.client.api.feed.posts.$post({
      json: { body: "@grill +20 Coins" },
    });
    expect(postRes.status).toBe(201);
    const createdPost = (await postRes.json()) as FeedPost;
    expect(createdPost.notice).toEqual({
      kind: "success",
      message: "20 Coins an Grill überwiesen.",
    });

    // 2. Antwort mit Singular-Schreibweise (+1 Coin)
    const replyRes = await grill.client.api.feed.posts.$post({
      json: { body: "@Tom +1 Coin", parentId: createdPost.id },
    });
    expect(replyRes.status).toBe(201);
    const createdReply = (await replyRes.json()) as FeedPost;
    expect(createdReply.notice).toEqual({
      kind: "success",
      message: "1 Coin an Tom überwiesen.",
    });

    // Kontostände prüfen (Antwort gibt zusätzlich coinRules.reward.reply)
    const tomAfter = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    const grillAfter = await (
      await grill.client.api.coins.profiles[":slug"].$get({
        param: { slug: "grill" },
      })
    ).json();

    // Kontostände prüfen (Antwort und Erwähnung geben zusätzlich coinRules.reward.reply)
    expect(tomAfter.balance).toBe(
      tomBefore + 50 - 20 + 1 + coinRules.reward.reply,
    );
    expect(grillAfter.balance).toBe(grillBefore + 20 - 1);

    // Kontoauszug von Grill enthält Hinweis auf den Beitrag
    expect(
      grillAfter.statement?.some(
        (entry) =>
          entry.amount === 20 &&
          entry.kind === "transfer" &&
          entry.memo ===
            `Überweisung von Tom · Feed-Beitrag #${createdPost.id}`,
      ),
    ).toBe(true);

    // Feed-Liste liefert beide Hinweise aus
    const feedRes = await tom.client.api.feed.posts.$get();
    expect(feedRes.status).toBe(200);
    const feedBody = (await feedRes.json()) as FeedPostsResponse;
    expect(feedBody.threads[0]?.notice).toEqual(createdPost.notice);
    expect(feedBody.threads[0]?.replies[0]?.notice).toEqual(
      createdReply.notice,
    );
  });

  it("meldet zu wenig Guthaben, unbekannte Namen, Selbst-Transfers und ungültige Beträge ohne Buchung", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const ledgerCountBefore = database.db.select().from(ledger).all().length;

    const cases = [
      {
        body: "@grill +999999 Coins",
        expectedMessage: /^Das Coin-Guthaben reicht dafür nicht aus\.$/,
      },
      {
        body: "@unbekannt +5 Coins",
        expectedMessage:
          /^Empfänger @unbekannt ist unbekannt\. Beispiel: @Name \+5 Coins Danke$/,
      },
      {
        body: "@tom +5 Coins",
        expectedMessage: /^Bitte wähle ein anderes Profil\.$/,
      },
      {
        body: "@grill +0 Coins",
        expectedMessage:
          /^Bitte gib einen ganzen Betrag von mindestens 1 Coin an\.$/,
      },
      {
        body: "@grill +1.5 Coins",
        expectedMessage:
          /^Bitte gib einen ganzen Betrag von mindestens 1 Coin an\.$/,
      },
    ];

    for (const testCase of cases) {
      const res = await tom.client.api.feed.posts.$post({
        json: { body: testCase.body },
      });
      expect(res.status).toBe(201);
      const post = (await res.json()) as FeedPost;
      expect(post.notice?.kind).toBe("error");
      expect(post.notice?.message).toMatch(testCase.expectedMessage);
    }

    expect(database.db.select().from(ledger).all()).toHaveLength(
      ledgerCountBefore,
    );
  });

  it("bleibt beim Bearbeiten, Löschen und erneuter Ereigniszustellung idempotent", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    await schlon.client.api.coins.profiles[":slug"].adjust.$post({
      param: { slug: "tom" },
      json: { amount: 50, memo: "Idempotenz-Test" },
    });

    const postRes = await tom.client.api.feed.posts.$post({
      json: { body: "@grill +15 Coins" },
    });
    expect(postRes.status).toBe(201);
    const createdPost = (await postRes.json()) as FeedPost;

    const ledgerAfterCreate = database.db.select().from(ledger).all().length;
    const tomBalanceAfterCreate = (
      await (
        await tom.client.api.coins.profiles[":slug"].$get({
          param: { slug: "tom" },
        })
      ).json()
    ).balance;
    const grillBalanceAfterCreate = (
      await (
        await grill.client.api.coins.profiles[":slug"].$get({
          param: { slug: "grill" },
        })
      ).json()
    ).balance;

    // 1. Beitrag bearbeiten -> keine zweite Buchung, Hinweis bleibt erhalten
    const editRes = await tom.client.api.feed.posts[":id"].$put({
      param: { id: String(createdPost.id) },
      json: { body: "@grill +15 Coins (bearbeitet)" },
    });
    expect(editRes.status).toBe(200);
    const editedPost = (await editRes.json()) as FeedPost;
    expect(editedPost.notice).toEqual(createdPost.notice);
    expect(database.db.select().from(ledger).all()).toHaveLength(
      ledgerAfterCreate,
    );

    // 2. Erneute Zustellung desselben Erstellungsereignisses -> keine zweite Buchung
    const createdEvent = database.db
      .select()
      .from(events)
      .where(eq(events.subjectId, createdPost.id))
      .all()
      .find((row) => row.type === "feed.post_created");
    expect(createdEvent).toBeDefined();
    if (createdEvent) {
      processPostTransfer(
        {
          ...createdEvent,
          data: { ...createdEvent.data, body: "@grill +15 Coins" },
        },
        database.db,
      );
    }
    expect(database.db.select().from(ledger).all()).toHaveLength(
      ledgerAfterCreate,
    );

    // 3. Beitrag löschen -> bestehende Buchungen bleiben erhalten
    const delRes = await tom.client.api.feed.posts[":id"].$delete({
      param: { id: String(createdPost.id) },
    });
    expect(delRes.status).toBe(200);

    const tomBalanceAfterDelete = (
      await (
        await tom.client.api.coins.profiles[":slug"].$get({
          param: { slug: "tom" },
        })
      ).json()
    ).balance;
    const grillBalanceAfterDelete = (
      await (
        await grill.client.api.coins.profiles[":slug"].$get({
          param: { slug: "grill" },
        })
      ).json()
    ).balance;

    expect(tomBalanceAfterDelete).toBe(tomBalanceAfterCreate);
    expect(grillBalanceAfterDelete).toBe(grillBalanceAfterCreate);
    expect(database.db.select().from(ledger).all()).toHaveLength(
      ledgerAfterCreate,
    );
  });

  it("speichert, begrenzt und liefert Personalisierungen für Druckartikel, Bild-Downloads und Daten-Artikel", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");

    // Guthaben für Tom bereitstellen
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: 250, memo: "Testguthaben Personalisierung" },
        })
      ).status,
    ).toBe(200);

    // Katalog liefert Merkmal `personal` als Datensatz und Käuferdaten für Vorschau
    const shopRes = await tom.client.api.coins.shop.$get();
    expect(shopRes.status).toBe(200);
    const shopData = await shopRes.json();
    expect(shopData.buyer).toEqual({
      name: "Tom",
      title: "Obdachlos",
    });

    for (const id of ["inspection", "mug", "shirt", "mobile", "desktop"]) {
      const entry = shopData.items.find((item) => item.id === id);
      expect(entry?.personal?.map((f) => f.key)).toEqual([
        "includeName",
        "includeTitle",
      ]);
    }
    expect(
      shopData.items
        .find((item) => item.id === "sick-note")
        ?.personal?.map((f) => f.key),
    ).toEqual(["reason"]);
    expect(
      shopData.items
        .find((item) => item.id === "parking-permit")
        ?.personal?.map((f) => f.key),
    ).toEqual(["vehicle"]);
    expect(
      shopData.items
        .find((item) => item.id === "employee")
        ?.personal?.map((f) => f.key),
    ).toEqual(["award"]);
    expect(
      shopData.items.find((item) => item.id === "bronze")?.personal,
    ).toBeNull();

    // Text > 80 Zeichen wird abgelehnt (400)
    const tooLong = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "sick-note" },
      json: { personalization: { reason: "x".repeat(81) } },
    });
    expect(tooLong.status).toBe(400);

    // Falscher Feldtyp wird abgelehnt (400)
    const wrongType = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "sick-note" },
      json: { personalization: { reason: true } },
    });
    expect(wrongType.status).toBe(400);

    // Krankmeldung mit eigenem Text (+ Steuerzeichen & unbekanntem Feld) kaufen
    const sickBuy = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "sick-note" },
      json: {
        personalization: {
          reason: "  Förderband\n<überhitzt> & „Kühlung“ nötig  ",
          unknownField: "ignored",
        },
      },
    });
    expect(sickBuy.status).toBe(201);

    // Parkausweis mit leerem Text fällt auf Standard zurück
    const parkingBuy = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "parking-permit" },
      json: { personalization: { vehicle: "   " } },
    });
    expect(parkingBuy.status).toBe(201);

    // Diensttasse mit abgewähltem Namen kaufen
    const mugBuy = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "mug" },
      json: {
        personalization: { includeName: false, includeTitle: true },
      },
    });
    expect(mugBuy.status).toBe(201);

    // Daten-Artikel mit eigenem `personal`-Feld ohne Code-Änderung
    database.db
      .insert(shopItems)
      .values({
        id: "daten-urkunde",
        name: "Daten-Urkunde",
        description: "Rein datengetriebener persönlicher Artikel.",
        price: 5,
        kind: "print",
        value: "custom-data-print",
        personal: [
          {
            key: "motto",
            label: "Wahlspruch",
            type: "text",
            defaultValue: "Norm ist Pflicht",
            maxLength: 40,
          },
        ],
      })
      .run();

    const dataItemTooLong = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "daten-urkunde" },
      json: { personalization: { motto: "a".repeat(41) } },
    });
    expect(dataItemTooLong.status).toBe(400);

    const dataItemOk = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "daten-urkunde" },
      json: { personalization: { motto: "Alles im Raster!" } },
    });
    expect(dataItemOk.status).toBe(201);

    // Gespeicherte Werte werden im Inventar und im Shop unverändert geliefert
    const account = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    const sickInv = account.inventory.find(
      (entry) => entry.item.id === "sick-note",
    );
    expect(sickInv?.personalization).toEqual({
      reason: "Förderband <überhitzt> & „Kühlung“ nötig",
    });
    const parkingInv = account.inventory.find(
      (entry) => entry.item.id === "parking-permit",
    );
    expect(parkingInv?.personalization).toEqual({
      vehicle: "Werks-LKW · Schlepper · Explorermobil",
    });
    const mugInv = account.inventory.find((entry) => entry.item.id === "mug");
    expect(mugInv?.personalization).toEqual({
      includeName: false,
      includeTitle: true,
    });
    const dataInv = account.inventory.find(
      (entry) => entry.item.id === "daten-urkunde",
    );
    expect(dataInv?.personalization).toEqual({ motto: "Alles im Raster!" });

    const shopAfter = await (await tom.client.api.coins.shop.$get()).json();
    expect(
      shopAfter.items.find((item) => item.id === "mug")?.ownedPersonalization,
    ).toEqual({ includeName: false, includeTitle: true });
  });

  it("gestaltet 24-h-Tafeln in Format S/M/L, schützt vor leeren/zu langen Texten und sperrt Bearbeitung nach Ablauf", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    // Guthaben für Tom und Rangliste mit eindeutiger Reihenfolge erzeugen
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: 400, memo: "Testguthaben Tafeln" },
        })
      ).status,
    ).toBe(200);

    // Grill verdient 30 Coins über eine Norm, Tom 0 verdiente Coins -> Grill liegt in der Rangliste vor Tom
    expect(
      (
        await grill.client.api.normen.series.$post({
          json: { code: 2100, title: "Ranglistenreihe" },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await grill.client.api.normen.norms.$post({
          json: {
            seriesCode: 2100,
            title: "Ranglisten-Norm",
            blueprintName: "BP-RANG",
            description: "Für Ranglisten-Test.",
          },
        })
      ).status,
    ).toBe(201);

    // Shop bietet alle drei 24-h-Tafel-Formate an
    const shopRes = await tom.client.api.coins.shop.$get();
    expect(shopRes.status).toBe(200);
    const shopData = await shopRes.json();
    expect(shopData.items.find((i) => i.id === "tafel-s")?.value).toBe("s");
    expect(shopData.items.find((i) => i.id === "spotlight")?.value).toBe("m");
    expect(shopData.items.find((i) => i.id === "tafel-l")?.value).toBe("l");

    // Leere, nur Leerzeichen und zu lange Texte (> 60 Zeichen) werden beim Kauf abgelehnt
    for (const badText of [
      "",
      "   ",
      "\n\t  ",
      "x".repeat(tafelTextMaxLength + 1),
    ]) {
      const res = await tom.client.api.coins.shop[":itemId"].$post({
        param: { itemId: "tafel-s" },
        json: { text: badText },
      });
      expect(res.status, `Kauf mit "${badText}"`).toBe(400);
    }

    // Format S und Format L kaufen
    const buyS = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "tafel-s" },
      json: {
        text: "Kleine Durchsage im Sektor",
        design: { color: "green", pattern: "dots", icon: "zap" },
      },
    });
    expect(buyS.status).toBe(201);
    const boughtS = await buyS.json();
    if (!("id" in boughtS)) throw new Error("Inventar-ID fehlt");

    const buyL = await tom.client.api.coins.shop[":itemId"].$post({
      param: { itemId: "tafel-l" },
      json: { text: "Große Baustellen-Meldung!" },
    });
    expect(buyL.status).toBe(201);

    // Bearbeiten während der 24 Stunden: Farbe, Muster, Symbol und Text ändern
    const editRes = await tom.client.api.coins.inventory[":id"].tafel.$put({
      param: { id: String(boughtS.id) },
      json: {
        text: "  Aktualisierte\nDurchsage!  ",
        design: { color: "blueprint", pattern: "grid", icon: "rocket" },
      },
    });
    expect(editRes.status).toBe(200);
    const edited = await editRes.json();
    expect(edited).toMatchObject({
      id: boughtS.id,
      text: "Aktualisierte Durchsage!",
      format: "s",
      design: { color: "blueprint", pattern: "grid", icon: "rocket" },
    });

    // Bearbeiten mit leerem oder zu langem Text -> 400
    expect(
      (
        await tom.client.api.coins.inventory[":id"].tafel.$put({
          param: { id: String(boughtS.id) },
          json: {
            text: "   ",
            design: { color: "orange", pattern: "solid", icon: "none" },
          },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await tom.client.api.coins.inventory[":id"].tafel.$put({
          param: { id: String(boughtS.id) },
          json: {
            text: "a".repeat(tafelTextMaxLength + 1),
            design: { color: "orange", pattern: "solid", icon: "none" },
          },
        })
      ).status,
    ).toBe(400);

    // Fremder Benutzer darf fremde Tafel nicht bearbeiten -> 404
    const foreignEdit = await grill.client.api.coins.inventory[
      ":id"
    ].tafel.$put({
      param: { id: String(boughtS.id) },
      json: {
        text: "Fremdversuch",
        design: { color: "alert", pattern: "stripes", icon: "flame" },
      },
    });
    expect(foreignEdit.status).toBe(404);

    // Ungültige Inventar-ID -> 400
    expect(
      (
        await tom.client.api.coins.inventory[":id"].tafel.$put({
          param: { id: "abc" },
          json: { text: "Test", design: defaultTafelDesign },
        })
      ).status,
    ).toBe(400);

    // /board liefert Rangliste (Grill vor Tom) und aktive Tafeln inkl. Format & Gestaltung
    const board = await (await tom.client.api.coins.board.$get()).json();
    expect(board.ranking[0]?.slug).toBe("grill");
    expect(board.ranking[0]?.earned).toBe(coinRules.reward.norm);
    const sEntry = board.spotlights.find((entry) => entry.id === boughtS.id);
    expect(sEntry).toMatchObject({
      name: "Tom",
      format: "s",
      text: "Aktualisierte Durchsage!",
      design: { color: "blueprint", pattern: "grid", icon: "rocket" },
    });

    // Simulierte Zeit: Kauf zum Zeitpunkt t0, nach 24 h + 1 s verschwunden & nicht mehr bearbeitbar
    const tomId = profileId("tom");
    const t0 = Date.parse("2026-12-08T10:00:00.000Z");
    const createdM = purchaseItem(
      database.db,
      tomId,
      "spotlight",
      {
        text: "Zeitbegrenzte M-Tafel",
        design: { color: "dusk", pattern: "truss", icon: "crown" },
      },
      t0,
    );

    const beforeExpiry = readBoard(
      database.db,
      t0 + coinRules.spotlightMs - 1000,
    );
    expect(
      beforeExpiry.spotlights.some((entry) => entry.id === createdM.id),
    ).toBe(true);
    expect(
      readShop(
        database.db,
        tomId,
        t0 + coinRules.spotlightMs - 1000,
      ).items.find((item) => item.id === "spotlight")?.owned,
    ).toBe(true);

    const afterExpiryMs = t0 + coinRules.spotlightMs + 1000;
    const afterExpiry = readBoard(database.db, afterExpiryMs);
    expect(
      afterExpiry.spotlights.some((entry) => entry.id === createdM.id),
    ).toBe(false);
    expect(
      readShop(database.db, tomId, afterExpiryMs).items.find(
        (item) => item.id === "spotlight",
      )?.owned,
    ).toBe(false);

    expect(() =>
      updateSpotlightTafel(
        database.db,
        tomId,
        createdM.id,
        "Zu spät",
        defaultTafelDesign,
        afterExpiryMs,
      ),
    ).toThrow("abgelaufen");
  });

  it("berechnet Wohlstandsstufen an allen Grenzen", () => {
    expect(titleForEarned(-10)).toBe("Obdachlos");
    expect(titleForEarned(0)).toBe("Obdachlos");
    expect(titleForEarned(9)).toBe("Obdachlos");
    expect(titleForEarned(10)).toBe("Armer Schlucker");
    expect(titleForEarned(29)).toBe("Armer Schlucker");
    expect(titleForEarned(30)).toBe("Geringverdiener");
    expect(titleForEarned(99)).toBe("Geringverdiener");
    expect(titleForEarned(100)).toBe("Mittelstand");
    expect(titleForEarned(249)).toBe("Mittelstand");
    expect(titleForEarned(250)).toBe("Mittelstand nach Merz'scher Definition");
    expect(titleForEarned(599)).toBe("Mittelstand nach Merz'scher Definition");
    expect(titleForEarned(600)).toBe("Kann sich eine RTX 5090 leisten");
    expect(titleForEarned(1499)).toBe("Kann sich eine RTX 5090 leisten");
    expect(titleForEarned(1500)).toBe("Bill-Gates-Level");
    expect(titleForEarned(99_999)).toBe("Bill-Gates-Level");

    for (let i = 0; i < coinRules.titles.length; i += 1) {
      const current = coinRules.titles[i];
      if (!current) continue;
      expect(titleForEarned(current.minimum)).toBe(current.name);
      if (i > 0) {
        const previous = coinRules.titles[i - 1];
        expect(titleForEarned(current.minimum - 1)).toBe(previous?.name);
      }
    }
  });

  it("kauft und rüstet animierte Namensstile unabhängig von Namensfarben aus", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");
    const tom = await createAuthenticatedClient(app, "tom");

    // Genug Coins für Namensfarbe + zwei Namensstile buchen
    expect(
      (
        await schlon.client.api.coins.profiles[":slug"].adjust.$post({
          param: { slug: "tom" },
          json: { amount: 200, memo: "Testguthaben Namensstil" },
        })
      ).status,
    ).toBe(200);

    const shopRes = await tom.client.api.coins.shop.$get();
    expect(shopRes.status).toBe(200);
    const shop = await shopRes.json();
    const styleItems = shop.items.filter((item) => item.kind === "name-style");
    expect(styleItems.map((item) => item.value).sort()).toEqual([
      "festive",
      "glitch",
      "gold",
      "marquee",
      "neon",
    ]);

    // Namensfarbe + ersten Namensstil kaufen
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "name-blue" },
          json: {},
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "style-neon" },
          json: {},
        })
      ).status,
    ).toBe(201);

    // Zweiten Namensstil kaufen -> ersetzt den ersten Stil, behält aber die Namensfarbe
    expect(
      (
        await tom.client.api.coins.shop[":itemId"].$post({
          param: { itemId: "style-gold" },
          json: {},
        })
      ).status,
    ).toBe(201);

    const accountRes = await tom.client.api.coins.profiles[":slug"].$get({
      param: { slug: "tom" },
    });
    expect(accountRes.status).toBe(200);
    const account = await accountRes.json();
    expect(account.nameColor).toBe("blue");
    expect(account.nameStyle).toBe("gold");

    const goldEntry = account.inventory.find(
      (entry) => entry.item.id === "style-gold",
    );
    const neonEntry = account.inventory.find(
      (entry) => entry.item.id === "style-neon",
    );
    expect(goldEntry?.active).toBe(true);
    expect(neonEntry?.active).toBe(false);

    const boardRes = await tom.client.api.coins.board.$get();
    expect(boardRes.status).toBe(200);
    const board = await boardRes.json();
    expect(board.cosmetics).toEqual(
      expect.arrayContaining([
        { slug: "tom", kind: "name-color", value: "blue" },
        { slug: "tom", kind: "name-style", value: "gold" },
      ]),
    );

    // Stil ablegen -> nameStyle wird null
    if (!goldEntry) throw new Error("goldEntry fehlt");
    const unequipRes = await tom.client.api.coins.inventory[":id"].equip.$post({
      param: { id: String(goldEntry.id) },
    });
    expect(unequipRes.status).toBe(200);
    expect(await unequipRes.json()).toEqual({ active: false });

    const afterUnequip = await (
      await tom.client.api.coins.profiles[":slug"].$get({
        param: { slug: "tom" },
      })
    ).json();
    expect(afterUnequip.nameStyle).toBeNull();
    expect(afterUnequip.nameColor).toBe("blue");
  });
});

describe("Überweisung per Beitrag mit Nachricht und Meldung", () => {
  async function fund(
    app: AppType,
    slug: string,
    amount: number,
  ): Promise<void> {
    const schlon = await createAuthenticatedClient(app, "schlon");
    await schlon.client.api.coins.profiles[":slug"].adjust.$post({
      param: { slug },
      json: { amount, memo: "Testguthaben" },
    });
  }

  async function post(
    client: Awaited<ReturnType<typeof createAuthenticatedClient>>["client"],
    body: string,
  ) {
    const res = await client.api.feed.posts.$post({ json: { body } });
    expect(res.status).toBe(201);
    return (await res.json()) as FeedPost;
  }

  it("überweist mit Nachricht hinter dem Betrag und nennt sie in der Bestätigung", async () => {
    const app = createTestApp();
    await fund(app, "tom", 50);
    const tom = await createAuthenticatedClient(app, "tom");
    const before = database.db.select().from(ledger).all().length;
    const created = await post(tom.client, "@schlon +11 Coins geile sau");
    expect(created.notice).toEqual({
      kind: "success",
      message: "11 Coins an Schlon überwiesen: „geile sau“",
    });
    expect(
      database.db
        .select()
        .from(ledger)
        .all()
        .filter((entry) => entry.kind === "transfer" && entry.amount === 11),
    ).toHaveLength(1);
    expect(database.db.select().from(ledger).all().length).toBeGreaterThan(
      before,
    );
  });

  it("zeigt bei unvollständigen Überweisungen eine Fehlermeldung mit Beispiel, ohne Buchung", async () => {
    const app = createTestApp();
    await fund(app, "tom", 50);
    const tom = await createAuthenticatedClient(app, "tom");
    const before = database.db.select().from(ledger).all().length;
    for (const body of [
      "@schlon +11",
      "@schlon +11 Danke",
      "@schlon + Coins",
    ]) {
      const created = await post(tom.client, body);
      expect(created.notice?.kind).toBe("error");
      expect(created.notice?.message).toContain("@Name +5 Coins Danke");
    }
    const unknown = await post(tom.client, "@unbekannt +1 Coin");
    expect(unknown.notice?.kind).toBe("error");
    expect(unknown.notice?.message).toContain("@Name +5 Coins Danke");
    expect(database.db.select().from(ledger).all()).toHaveLength(before);
  });

  it("lässt normale Beiträge mit „+1 Coin“ im Satz unberührt", async () => {
    const app = createTestApp();
    await fund(app, "tom", 50);
    const tom = await createAuthenticatedClient(app, "tom");
    const before = database.db.select().from(ledger).all().length;
    for (const body of [
      "Ich gebe @schlon +1 Coin für den Tipp",
      "Gib mir +1 Coin bitte",
      "@schlon danke für alles",
    ]) {
      const created = await post(tom.client, body);
      expect(created.notice).toBeUndefined();
    }
    expect(database.db.select().from(ledger).all()).toHaveLength(before);
  });

  it("liefert die Meldung einmalig mit Absender, Betrag und Nachricht und fasst mehrere zusammen", async () => {
    const app = createTestApp();
    await fund(app, "tom", 100);
    const tom = await createAuthenticatedClient(app, "tom");
    const schlon = await createAuthenticatedClient(app, "schlon");

    expect(await (await schlon.client.api.coins.notices.$get()).json()).toEqual(
      { items: [], total: 0 },
    );

    await post(tom.client, "@schlon +11 Coins geile sau");
    const first = await (await schlon.client.api.coins.notices.$get()).json();
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      senderName: "Tom",
      amount: 11,
      message: "geile sau",
    });
    expect(first.total).toBe(11);

    await post(tom.client, "@schlon +4 Coins");
    await post(tom.client, "@schlon +10 Coins Danke");
    const several = await (await schlon.client.api.coins.notices.$get()).json();
    expect(several.items.map((item) => item.amount)).toEqual([11, 4, 10]);
    expect(several.items[1]?.message).toBeNull();
    expect(several.total).toBe(25);

    const lastId = several.items[2]?.id ?? 0;
    const ack = await schlon.client.api.coins.notices.ack.$post({
      json: { upTo: lastId },
    });
    expect(ack.status).toBe(200);
    expect(await (await schlon.client.api.coins.notices.$get()).json()).toEqual(
      { items: [], total: 0 },
    );

    await post(tom.client, "@schlon +1 Coin");
    const next = await (await schlon.client.api.coins.notices.$get()).json();
    expect(next.items).toHaveLength(1);
    expect(next.total).toBe(1);
  });

  it("zeigt nur eigene Meldungen und lässt fremde nicht bestätigen", async () => {
    const app = createTestApp();
    await fund(app, "tom", 100);
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");
    const schlon = await createAuthenticatedClient(app, "schlon");
    await post(tom.client, "@schlon +5 Coins geheim");

    expect(await (await grill.client.api.coins.notices.$get()).json()).toEqual({
      items: [],
      total: 0,
    });
    const foreignId =
      (await (await schlon.client.api.coins.notices.$get()).json()).items[0]
        ?.id ?? 0;
    await grill.client.api.coins.notices.ack.$post({
      json: { upTo: foreignId },
    });
    expect(
      (await (await schlon.client.api.coins.notices.$get()).json()).items,
    ).toHaveLength(1);

    const anonymous = await app.request("/api/coins/notices");
    expect(anonymous.status).toBe(403);
    const anonymousAck = await app.request("/api/coins/notices/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upTo: 1 }),
    });
    expect(anonymousAck.status).toBe(403);
    const invalid = await app.request("/api/coins/notices/ack", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: tom.cookie },
      body: JSON.stringify({ upTo: "x" }),
    });
    expect(invalid.status).toBe(400);
  });
});
