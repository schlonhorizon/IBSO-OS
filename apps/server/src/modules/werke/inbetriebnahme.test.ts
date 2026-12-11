import { randomInt, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { coinRules } from "@ibso/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";

const pin = randomInt(10000).toString().padStart(4, "0");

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
  dataDir = mkdtempSync(join(tmpdir(), "werke-inbetrieb-"));
  app = createApp({ db: database.db, sessionSecret: randomUUID(), dataDir });
});

afterEach(() => {
  database.sqlite.close();
  rmSync(dataDir, { recursive: true, force: true });
});

async function login(slug: string) {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, pin }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  const { profile } = await response.json();
  const request = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Cookie", cookie);
    if (typeof init.body === "string") {
      headers.set("Content-Type", "application/json");
    }
    return app.request(path, { ...init, headers });
  };
  return { request, profile };
}

type Session = Awaited<ReturnType<typeof login>>;

const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

async function setStatus(
  session: Session,
  id: number,
  status: string,
  extra: object = {},
) {
  const response = await session.request(
    `/api/werke/${id}`,
    send("PUT", { name: "Beton", status, ...extra }),
  );
  expect(response.status).toBe(200);
}

async function balance(session: Session, slug: string) {
  const response = await session.request(`/api/coins/profiles/${slug}`);
  return (await response.json()) as {
    balance: number;
    statement: { kind: string; amount: number; memo: string }[];
  };
}

async function notices(session: Session) {
  const response = await session.request("/api/feed/activity");
  const { items } = (await response.json()) as {
    items: { type: string; summary: string; category: string }[];
  };
  return items.filter((item) => item.type === "werk.commissioned");
}

function commissionedEvents() {
  return database.db
    .select()
    .from(events)
    .all()
    .filter((event) => event.type === "werk.commissioned");
}

describe("Inbetriebnahme eines Werks", () => {
  async function plant(session: Session, responsibleId: number | null) {
    const response = await session.request(
      "/api/werke",
      send("POST", { name: "Beton", responsibleId }),
    );
    expect(response.status).toBe(201);
    return (await response.json()) as { id: number };
  }

  it("meldet im Feed und bucht Coins genau einmal, auch bei Statuswechseln", async () => {
    const tom = await login("tom");
    const grill = await login("grill");
    const werk = await plant(tom, grill.profile.id);

    await setStatus(tom, werk.id, "im_bau", {
      responsibleId: grill.profile.id,
    });
    expect(commissionedEvents()).toHaveLength(0);
    expect((await balance(grill, "grill")).balance).toBe(0);

    const active = { responsibleId: grill.profile.id };
    await setStatus(tom, werk.id, "in_betrieb", active);
    await setStatus(tom, werk.id, "in_betrieb", active); // Wiederholung
    await setStatus(tom, werk.id, "stillgelegt", active);
    await setStatus(tom, werk.id, "in_betrieb", active); // erneut
    await setStatus(tom, werk.id, "in_betrieb", active);

    const account = await balance(grill, "grill");
    expect(account.balance).toBe(coinRules.reward.werk);
    expect(coinRules.reward.werk).toBe(coinRules.reward.norm);
    expect(account.statement.filter((e) => e.kind === "werk")).toHaveLength(1);
    expect((await balance(tom, "tom")).balance).toBe(0);

    expect(commissionedEvents()).toHaveLength(1);
    const feed = await notices(tom);
    expect(feed).toHaveLength(1);
    expect(feed[0]?.summary).toBe(
      "Werk Beton wurde amtlich in Betrieb genommen.",
    );
    expect(feed[0]?.category).toBe("werk");
  });

  it("zählt auch das Anlegen direkt „In Betrieb“ einmal", async () => {
    const tom = await login("tom");
    const response = await tom.request(
      "/api/werke",
      send("POST", {
        name: "Eisen",
        status: "in_betrieb",
        responsibleId: tom.profile.id,
      }),
    );
    const { id } = await response.json();
    expect(commissionedEvents()).toHaveLength(1);
    await setStatus(tom, id, "geplant", { responsibleId: tom.profile.id });
    await setStatus(tom, id, "in_betrieb", { responsibleId: tom.profile.id });
    expect(commissionedEvents()).toHaveLength(1);
    expect((await balance(tom, "tom")).balance).toBe(coinRules.reward.werk);
  });

  it("meldet ohne Verantwortlichen, bucht aber nichts", async () => {
    const tom = await login("tom");
    const werk = await plant(tom, null);
    await setStatus(tom, werk.id, "in_betrieb");
    expect(await notices(tom)).toHaveLength(1);
    expect((await balance(tom, "tom")).balance).toBe(0);
  });

  it("bleibt einmalig, wenn die Meldung aus dem Feed gelöscht wurde", async () => {
    const tom = await login("tom");
    const admin = await login("schlon");
    const werk = await plant(tom, tom.profile.id);
    const extra = { responsibleId: tom.profile.id };
    await setStatus(tom, werk.id, "in_betrieb", extra);
    const [event] = commissionedEvents();
    const removed = await admin.request(`/api/feed/activity/${event?.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(200);

    await setStatus(tom, werk.id, "stillgelegt", extra);
    await setStatus(tom, werk.id, "in_betrieb", extra);
    expect(commissionedEvents()).toHaveLength(0);
    expect(await notices(tom)).toHaveLength(0);
    expect((await balance(tom, "tom")).balance).toBe(coinRules.reward.werk);
  });

  it("verdoppelt die Gutschrift nicht, wenn das Ereignis erneut zugestellt wird", async () => {
    const tom = await login("tom");
    const werk = await plant(tom, tom.profile.id);
    await setStatus(tom, werk.id, "in_betrieb", {
      responsibleId: tom.profile.id,
    });
    const [event] = commissionedEvents();
    if (!event) throw new Error("Ereignis fehlt");
    const { manifest } = await import("../coins/index.ts");
    manifest.subscriptions["werk.commissioned"](event, database.db);
    manifest.subscriptions["werk.commissioned"](event, database.db);
    expect((await balance(tom, "tom")).balance).toBe(coinRules.reward.werk);
  });
});

describe("Route der letzten Inbetriebnahmen", () => {
  type Entry = {
    werkId: number;
    werkName: string;
    employeeName: string;
    at: string;
  };

  async function recent(session: Session) {
    const response = await session.request("/api/werke/inbetriebnahmen");
    expect(response.status).toBe(200);
    return (await response.json()) as Entry[];
  }

  async function commission(session: Session, responsibleId: number | null) {
    const created = await session.request(
      "/api/werke",
      send("POST", { name: "Beton", responsibleId }),
    );
    const werk = (await created.json()) as { id: number };
    await setStatus(session, werk.id, "in_betrieb", { responsibleId });
    return werk.id;
  }

  it("ist ohne Inbetriebnahme leer", async () => {
    const tom = await login("tom");
    expect(await recent(tom)).toEqual([]);
  });

  it("liefert Werk, Verantwortlichen und den Zeitpunkt des Ereignisses", async () => {
    const tom = await login("tom");
    const grill = await login("grill");
    const id = await commission(tom, grill.profile.id);
    const [event] = commissionedEvents();
    const [entry] = await recent(tom);
    expect(entry).toEqual({
      werkId: id,
      werkName: "Beton",
      employeeName: grill.profile.name,
      at: event?.createdAt,
    });
  });

  it("nimmt ohne Verantwortlichen den Auslöser", async () => {
    const tom = await login("tom");
    await commission(tom, null);
    expect((await recent(tom))[0]?.employeeName).toBe(tom.profile.name);
  });

  it("richtet sich nach dem Ereignis, nicht nach updatedAt, und läuft nach 48 Stunden ab", async () => {
    const tom = await login("tom");
    const id = await commission(tom, tom.profile.id);
    const old = new Date(Date.now() - 49 * 3_600_000).toISOString();
    database.db.update(events).set({ createdAt: old }).run();
    // Eine Bearbeitung ändert updatedAt, bringt die Inbetriebnahme aber nicht zurück.
    await setStatus(tom, id, "in_betrieb", { responsibleId: tom.profile.id });
    expect(await recent(tom)).toEqual([]);
    const recentStamp = new Date(Date.now() - 47 * 3_600_000).toISOString();
    database.db.update(events).set({ createdAt: recentStamp }).run();
    expect(await recent(tom)).toHaveLength(1);
  });

  it("lässt archivierte oder nicht mehr laufende Werke weg", async () => {
    const tom = await login("tom");
    const id = await commission(tom, tom.profile.id);
    await setStatus(tom, id, "stillgelegt", { responsibleId: tom.profile.id });
    expect(await recent(tom)).toEqual([]);
  });
});
