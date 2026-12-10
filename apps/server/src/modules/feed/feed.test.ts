import { randomInt, randomUUID } from "node:crypto";
import {
  FEED_POST_MAX_LENGTH,
  FEED_REACTION_TYPES,
  type FeedActivityResponse,
  type FeedPost,
  type FeedPostsResponse,
  type FeedThread,
  type FeedToggleReactionResponse,
} from "@ibso/shared";
import { eq } from "drizzle-orm";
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
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { feedReadStates, mentions, posts, reactions } from "./schema.ts";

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

describe("Feed-API (/api/feed)", () => {
  it("lehnt alle Routen ohne Sitzung mit 403 ab und schreibt nichts", async () => {
    const app = createTestApp();

    for (const [method, path, body] of [
      ["GET", "/api/feed/posts"],
      ["GET", "/api/feed/posts/1"],
      ["POST", "/api/feed/posts", { body: "Unbefugt" }],
      ["PUT", "/api/feed/posts/1", { body: "Unbefugt" }],
      ["DELETE", "/api/feed/posts/1"],
      ["POST", "/api/feed/posts/1/reactions", { type: "normgerecht" }],
      ["GET", "/api/feed/activity"],
    ] as const) {
      const res = await app.request(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error: { code: "session_required", message: "Anmeldung erforderlich." },
      });
    }

    expect(database.db.select().from(posts).all()).toHaveLength(0);
  });

  it("lehnt Zugriffe vor Vergabe einer eigenen PIN mit 403 ab", async () => {
    const app = createTestApp();
    const { cookie } = await loginWithStartPin(app, "tom");

    const res = await app.request("/api/feed/posts", {
      headers: { cookie },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: {
        code: "pin_change_required",
        message: "Bitte zuerst eine eigene PIN festlegen.",
      },
    });
  });

  it("erstellt Beiträge bis 140 Zeichen, lehnt 141 Zeichen und leere Texte deutsch ab", async () => {
    const app = createTestApp();
    const { client } = await createAuthenticatedClient(app, "tom");

    const exact140 = "A".repeat(FEED_POST_MAX_LENGTH);
    const okRes = await client.api.feed.posts.$post({
      json: { body: exact140 },
    });
    expect(okRes.status).toBe(201);
    const created = (await okRes.json()) as FeedPost;
    expect(created.body).toBe(exact140);
    expect(created.author.slug).toBe("tom");
    expect(created.editedAt).toBeNull();
    expect(created.reactions.map((r) => r.type)).toEqual([
      ...FEED_REACTION_TYPES,
    ]);

    const over141Res = await client.api.feed.posts.$post({
      json: { body: "B".repeat(FEED_POST_MAX_LENGTH + 1) },
    });
    expect(over141Res.status).toBe(400);
    expect(await over141Res.json()).toEqual({
      error: {
        code: "validation_error",
        message: "Ein Beitrag darf höchstens 140 Zeichen lang sein.",
      },
    });

    const emptyRes = await client.api.feed.posts.$post({
      json: { body: "   " },
    });
    expect(emptyRes.status).toBe(400);
    expect(await emptyRes.json()).toEqual({
      error: {
        code: "validation_error",
        message: "Bitte einen Text eingeben.",
      },
    });

    const createdEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.post_created"))
      .all();
    expect(createdEvents).toHaveLength(1);
    expect(createdEvents[0]?.subjectType).toBe("post");
    expect(createdEvents[0]?.subjectId).toBe(created.id);
  });

  it("speichert @Erwähnungen, verknüpft Antworten als Diskussionsfaden und liefert Einzelansicht", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    const rootRes = await tom.client.api.feed.posts.$post({
      json: {
        body: "Hallo @Schlon und @Rudolf, schaut mal in #1101 (nicht mail@grill.de)!",
      },
    });
    expect(rootRes.status).toBe(201);
    const root = (await rootRes.json()) as FeedPost;
    expect(root.mentions.map((m) => m.slug).sort()).toEqual([
      "rudolf",
      "schlon",
    ]);

    const storedMentions = database.db
      .select()
      .from(mentions)
      .where(eq(mentions.postId, root.id))
      .all();
    expect(storedMentions).toHaveLength(2);

    const missingParentRes = await grill.client.api.feed.posts.$post({
      json: { body: "Antwort ins Leere", parentId: 99999 },
    });
    expect(missingParentRes.status).toBe(404);

    const replyRes = await grill.client.api.feed.posts.$post({
      json: { body: "Gute Idee @tom!", parentId: root.id },
    });
    expect(replyRes.status).toBe(201);
    const reply = (await replyRes.json()) as FeedPost;
    expect(reply.parentId).toBe(root.id);
    expect(reply.replyToAuthor).toBeNull();

    const nestedReplyRes = await tom.client.api.feed.posts.$post({
      json: { body: "Danke für die Rückmeldung!", parentId: reply.id },
    });
    expect(nestedReplyRes.status).toBe(201);
    const nestedReply = (await nestedReplyRes.json()) as FeedPost;
    expect(nestedReply.parentId).toBe(reply.id);
    expect(nestedReply.replyToAuthor?.slug).toBe("grill");

    const listRes = await tom.client.api.feed.posts.$get();
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expectTypeOf(listData).toEqualTypeOf<FeedPostsResponse>();
    expect(listData.threads).toHaveLength(1);
    expect(listData.threads[0]?.id).toBe(root.id);
    expect(listData.threads[0]?.replies.map((r) => r.id)).toEqual([
      reply.id,
      nestedReply.id,
    ]);
    expect(listData.profiles.some((p) => p.slug === "schlon")).toBe(true);

    const threadByReplyRes = await tom.client.api.feed.posts[":id"].$get({
      param: { id: String(reply.id) },
    });
    expect(threadByReplyRes.status).toBe(200);
    const threadData = (await threadByReplyRes.json()) as FeedThread;
    expect(threadData.id).toBe(root.id);
    expect(threadData.replies).toHaveLength(2);

    const notFoundRes = await tom.client.api.feed.posts[":id"].$get({
      param: { id: "999999" },
    });
    expect(notFoundRes.status).toBe(404);
  });

  it("erlaubt Bearbeiten und Löschen nur Autor und Admin (Schlon), sonst 403", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");
    const schlon = await createAuthenticatedClient(app, "schlon");

    const createdRes = await tom.client.api.feed.posts.$post({
      json: { body: "Erster Entwurf @grill" },
    });
    expect(createdRes.status).toBe(201);
    const post = (await createdRes.json()) as FeedPost;

    // Fremder Nicht-Admin (Grill) darf weder bearbeiten noch löschen -> 403
    const forbiddenEdit = await grill.client.api.feed.posts[":id"].$put({
      param: { id: String(post.id) },
      json: { body: "Gekapert" },
    });
    expect(forbiddenEdit.status).toBe(403);

    const forbiddenDelete = await grill.client.api.feed.posts[":id"].$delete({
      param: { id: String(post.id) },
    });
    expect(forbiddenDelete.status).toBe(403);

    // Autor (Tom) darf bearbeiten -> editedAt gesetzt, Mentions aktualisiert, Event geschrieben
    const authorEdit = await tom.client.api.feed.posts[":id"].$put({
      param: { id: String(post.id) },
      json: { body: "Korrigiert @FlxwDNS" },
    });
    expect(authorEdit.status).toBe(200);
    const editedByAuthor = (await authorEdit.json()) as FeedPost;
    expect(editedByAuthor.body).toBe("Korrigiert @FlxwDNS");
    expect(editedByAuthor.editedAt).not.toBeNull();
    expect(editedByAuthor.mentions.map((m) => m.slug)).toEqual(["flxwdns"]);

    // 141 Zeichen beim Bearbeiten ablehnen
    const tooLongEdit = await tom.client.api.feed.posts[":id"].$put({
      param: { id: String(post.id) },
      json: { body: "X".repeat(141) },
    });
    expect(tooLongEdit.status).toBe(400);

    // Admin (Schlon) darf fremden Beitrag bearbeiten
    const adminEdit = await schlon.client.api.feed.posts[":id"].$put({
      param: { id: String(post.id) },
      json: { body: "Von Verwaltung angepasst" },
    });
    expect(adminEdit.status).toBe(200);
    const editedByAdmin = (await adminEdit.json()) as FeedPost;
    expect(editedByAdmin.body).toBe("Von Verwaltung angepasst");
    expect(editedByAdmin.editedAt).not.toBeNull();

    // Antwort anlegen, um Cascade-Delete zu prüfen
    await grill.client.api.feed.posts.$post({
      json: { body: "Antwort dazu", parentId: post.id },
    });

    // Admin (Schlon) darf fremden Beitrag löschen
    const adminDelete = await schlon.client.api.feed.posts[":id"].$delete({
      param: { id: String(post.id) },
    });
    expect(adminDelete.status).toBe(200);
    expect(await adminDelete.json()).toEqual({ ok: true, id: post.id });
    expect(database.db.select().from(posts).all()).toHaveLength(0);

    // Autor darf eigenen Beitrag löschen
    const ownPostRes = await grill.client.api.feed.posts.$post({
      json: { body: "Eigener Beitrag von Grill" },
    });
    const ownPost = (await ownPostRes.json()) as FeedPost;
    const ownDelete = await grill.client.api.feed.posts[":id"].$delete({
      param: { id: String(ownPost.id) },
    });
    expect(ownDelete.status).toBe(200);

    const editedEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.post_edited"))
      .all();
    expect(editedEvents).toHaveLength(2);

    const deletedEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.post_deleted"))
      .all();
    expect(deletedEvents).toHaveLength(2);
  });

  it("schaltet IBSO-Reaktionen um und protokolliert feed.reacted", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    const postRes = await tom.client.api.feed.posts.$post({
      json: { body: "Neues Förderband ohne Knoten!" },
    });
    const post = (await postRes.json()) as FeedPost;

    const r1 = await tom.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    expect(r1.status).toBe(200);
    const data1 = (await r1.json()) as FeedToggleReactionResponse;
    expect(data1.active).toBe(true);
    expect(data1.reactions.find((r) => r.type === "normgerecht")).toMatchObject(
      {
        count: 1,
        reactedByMe: true,
      },
    );

    const r2 = await grill.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    expect(r2.status).toBe(200);
    const data2 = (await r2.json()) as FeedToggleReactionResponse;
    expect(data2.reactions.find((r) => r.type === "normgerecht")).toMatchObject(
      {
        count: 2,
        reactedByMe: true,
      },
    );

    // Auch "abweichung" testen
    const res = await grill.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "abweichung" },
    });
    expect(res.status).toBe(200);

    // Erneutes Klicken entfernt die Reaktion wieder
    const toggleOff = await tom.client.api.feed.posts[":id"].reactions.$post({
      param: { id: String(post.id) },
      json: { type: "normgerecht" },
    });
    expect(toggleOff.status).toBe(200);
    const dataOff = (await toggleOff.json()) as FeedToggleReactionResponse;
    expect(dataOff.active).toBe(false);
    expect(
      dataOff.reactions.find((r) => r.type === "normgerecht"),
    ).toMatchObject({
      count: 1,
      reactedByMe: false,
    });

    // Unbekannte oder entfernte Reaktion ablehnen
    for (const invalidType of [
      "unbekannt",
      "spaghetti",
      "rudolf_schmilzt",
    ] as const) {
      const invalidRes = await tom.request(
        `/api/feed/posts/${post.id}/reactions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: invalidType }),
        },
      );
      expect(invalidRes.status).toBe(400);
    }

    // Unbekannter Beitrag -> 404
    const missingRes = await tom.client.api.feed.posts[":id"].reactions.$post({
      param: { id: "99999" },
      json: { type: "abweichung" },
    });
    expect(missingRes.status).toBe(404);

    expect(database.db.select().from(reactions).all()).toHaveLength(2);
    const reactedEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.reacted"))
      .all();
    expect(reactedEvents).toHaveLength(4);
  });

  it("filtert alte Reaktionstypen (spaghetti, rudolf_schmilzt) aus der Datenbank sauber heraus", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grillRow = database.db
      .select()
      .from(profiles)
      .where(eq(profiles.slug, "grill"))
      .get();
    expect(grillRow).toBeDefined();
    if (!grillRow) return;

    const postRes = await tom.client.api.feed.posts.$post({
      json: { body: "Altbestand prüfen" },
    });
    const post = (await postRes.json()) as FeedPost;

    // Alte Reaktionstypen direkt in der DB hinterlegen
    database.db
      .insert(reactions)
      .values([
        {
          postId: post.id,
          profileId: grillRow.id,
          type: "spaghetti" as never,
        },
        {
          postId: post.id,
          profileId: grillRow.id,
          type: "rudolf_schmilzt" as never,
        },
      ])
      .run();

    const listRes = await tom.client.api.feed.posts.$get();
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as FeedPostsResponse;
    expect(listData.threads[0]?.reactions.map((r) => r.type)).toEqual([
      "normgerecht",
      "abweichung",
    ]);

    const threadRes = await tom.client.api.feed.posts[":id"].$get({
      param: { id: String(post.id) },
    });
    expect(threadRes.status).toBe(200);
    const threadData = (await threadRes.json()) as FeedThread;
    expect(threadData.reactions.map((r) => r.type)).toEqual([
      "normgerecht",
      "abweichung",
    ]);
  });

  it("liefert automatische Meldungen getrennt aus dem Kern-Ereignisprotokoll", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const tomRow = database.db
      .select()
      .from(profiles)
      .where(eq(profiles.slug, "tom"))
      .get();
    expect(tomRow).toBeDefined();
    if (!tomRow) return;

    // Direkt Ereignisse in die Kern-Tabelle `events` schreiben (inkl. ausgeschlossener Typen)
    database.db
      .insert(events)
      .values([
        {
          type: "norm.created",
          actorId: tomRow.id,
          subjectType: "norm",
          subjectId: 42,
          data: { ibsoId: "IBSO 1101", number: 1101, title: "Basis-Fundament" },
          createdAt: "2026-12-07T10:00:00.000Z",
        },
        {
          type: "series.created",
          actorId: tomRow.id,
          subjectType: "series",
          subjectId: 2100,
          data: { code: 2100, title: "Zugtrassen" },
          createdAt: "2026-12-07T10:05:00.000Z",
        },
        {
          type: "profile.updated",
          actorId: tomRow.id,
          subjectType: "profile",
          subjectId: tomRow.id,
          data: { slug: "tom", name: "Tom", status: "in der Kantine" },
          createdAt: "2026-12-07T10:10:00.000Z",
        },
        {
          type: "auth.failed",
          actorId: null,
          subjectType: "profile",
          subjectId: null,
          data: { reason: "invalid_pin" },
          createdAt: "2026-12-07T10:12:00.000Z",
        },
        {
          type: "feed.post_created",
          actorId: tomRow.id,
          subjectType: "post",
          subjectId: 1,
          data: { postId: 1 },
          createdAt: "2026-12-07T10:15:00.000Z",
        },
      ])
      .run();

    // Menschen-Feed bleibt leer (automatische Meldungen erscheinen dort NICHT!)
    const postsRes = await tom.client.api.feed.posts.$get();
    expect(postsRes.status).toBe(200);
    const postsData = (await postsRes.json()) as FeedPostsResponse;
    expect(postsData.threads).toHaveLength(0);

    // Automatische Meldungen enthalten nur Systemereignisse (neueste zuerst)
    const activityRes = await tom.client.api.feed.activity.$get();
    expect(activityRes.status).toBe(200);
    const activityData = await activityRes.json();
    expectTypeOf(activityData).toEqualTypeOf<FeedActivityResponse>();
    expect(activityData.items).toHaveLength(3);
    expect(activityData.items.map((item) => item.type)).toEqual([
      "profile.updated",
      "series.created",
      "norm.created",
    ]);
    expect(activityData.items[2]).toMatchObject({
      category: "norm",
      targetLabel: "IBSO 1101",
      targetPath: "/norm/42",
    });
    expect(activityData.items[2]?.summary).toContain("Basis-Fundament");
  });

  it("erlaubt nur Admins das Löschen automatischer Meldungen (403 für normale Nutzer) und protokolliert das Löschen", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const schlon = await createAuthenticatedClient(app, "schlon");

    const inserted = database.db
      .insert(events)
      .values([
        {
          type: "norm.created",
          actorId: 1,
          subjectType: "norm",
          subjectId: 42,
          data: { ibsoId: "IBSO 1101", number: 1101, title: "Basis-Fundament" },
          createdAt: "2026-12-07T10:00:00.000Z",
        },
        {
          type: "auth.failed",
          actorId: null,
          subjectType: "profile",
          subjectId: null,
          data: { reason: "invalid_pin" },
          createdAt: "2026-12-07T10:05:00.000Z",
        },
      ])
      .returning()
      .all();

    const normEvent = inserted[0];
    const authEvent = inserted[1];
    expect(normEvent).toBeDefined();
    expect(authEvent).toBeDefined();
    if (!normEvent || !authEvent) return;

    // Normaler Nutzer erhält 403
    const forbiddenRes = await tom.client.api.feed.activity[":id"].$delete({
      param: { id: String(normEvent.id) },
    });
    expect(forbiddenRes.status).toBe(403);

    // Nicht-Meldungs-Ereignis (auth.failed) und unbekannte ID liefern 404 für Admin
    const nonActivityRes = await schlon.client.api.feed.activity[":id"].$delete(
      {
        param: { id: String(authEvent.id) },
      },
    );
    expect(nonActivityRes.status).toBe(404);

    const missingRes = await schlon.client.api.feed.activity[":id"].$delete({
      param: { id: "999999" },
    });
    expect(missingRes.status).toBe(404);

    // Admin darf automatische Meldung löschen
    const deleteRes = await schlon.client.api.feed.activity[":id"].$delete({
      param: { id: String(normEvent.id) },
    });
    expect(deleteRes.status).toBe(200);
    expect(await deleteRes.json()).toEqual({ ok: true, id: normEvent.id });

    // Meldung ist verschwunden und taucht auch nicht als Lösch-Meldung im Reiter auf
    const activityAfter = await schlon.client.api.feed.activity.$get();
    expect(activityAfter.status).toBe(200);
    expect(await activityAfter.json()).toEqual({ items: [] });

    // Löschvorgang ist im Kern-Ereignisprotokoll vermerkt
    const auditEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.activity_deleted"))
      .all();
    expect(auditEvents).toHaveLength(1);
    expect(auditEvents[0]).toMatchObject({
      type: "feed.activity_deleted",
      subjectType: "event",
      subjectId: normEvent.id,
      data: {
        eventId: normEvent.id,
        deletedType: "norm.created",
      },
    });
  });

  it("vermeidet ID-Wiederverwendung beim Löschen der höchsten Ereignis-ID und rollt bei Audit-Fehler zurück", async () => {
    const app = createTestApp();
    const schlon = await createAuthenticatedClient(app, "schlon");

    const highestEvent = database.db
      .insert(events)
      .values({
        type: "norm.created",
        actorId: 1,
        subjectType: "norm",
        subjectId: 99,
        data: { ibsoId: "IBSO 9901", number: 9901, title: "Höchste ID" },
        createdAt: "2026-12-07T11:00:00.000Z",
      })
      .returning()
      .get();

    // (a) Löschen der höchsten Ereignis-ID: Audit-Eintrag bekommt eine neue, größere ID
    const deleteRes = await schlon.client.api.feed.activity[":id"].$delete({
      param: { id: String(highestEvent.id) },
    });
    expect(deleteRes.status).toBe(200);

    const auditEvents = database.db
      .select()
      .from(events)
      .where(eq(events.type, "feed.activity_deleted"))
      .all();
    expect(auditEvents).toHaveLength(1);
    expect(auditEvents[0]?.subjectId).toBe(highestEvent.id);
    expect(auditEvents[0]?.id).not.toBe(highestEvent.id);
    expect(auditEvents[0]?.id).toBeGreaterThan(highestEvent.id);

    // (b) Erzwungener Audit-Schreibfehler lässt die Meldung unversehrt
    const protectedEvent = database.db
      .insert(events)
      .values({
        type: "norm.created",
        actorId: 1,
        subjectType: "norm",
        subjectId: 100,
        data: { ibsoId: "IBSO 9902", number: 9902, title: "Atomar" },
        createdAt: "2026-12-07T11:05:00.000Z",
      })
      .returning()
      .get();

    database.db.$client.exec(`
      CREATE TRIGGER block_feed_audit_insert
      BEFORE INSERT ON events
      WHEN NEW.type = 'feed.activity_deleted'
      BEGIN
        SELECT RAISE(ABORT, 'audit_write_failed');
      END;
    `);

    try {
      const failedRes = await schlon.client.api.feed.activity[":id"].$delete({
        param: { id: String(protectedEvent.id) },
      });
      expect(failedRes.status).toBe(500);
    } finally {
      database.db.$client.exec(
        "DROP TRIGGER IF EXISTS block_feed_audit_insert;",
      );
    }

    const stillPresent = database.db
      .select()
      .from(events)
      .where(eq(events.id, protectedEvent.id))
      .get();
    expect(stillPresent).toBeDefined();
    expect(stillPresent?.id).toBe(protectedEvent.id);
  });
});

describe("Ungelesen-Zähler (/api/feed/unread, /api/feed/read)", () => {
  const FUTURE = "2999-01-01T00:00:00.000Z";

  async function unread(
    client: Awaited<ReturnType<typeof createAuthenticatedClient>>,
  ) {
    const res = await client.request("/api/feed/unread");
    expect(res.status).toBe(200);
    return ((await res.json()) as { count: number }).count;
  }

  function profileId(slug: string) {
    const row = database.db
      .select()
      .from(profiles)
      .where(eq(profiles.slug, slug))
      .get();
    if (!row) throw new Error(`Profil ${slug} fehlt`);
    return row.id;
  }

  it("verlangt eine Sitzung für beide Routen", async () => {
    const app = createTestApp();
    for (const [method, path] of [
      ["GET", "/api/feed/unread"],
      ["POST", "/api/feed/read"],
    ] as const) {
      const res = await app.request(path, { method });
      expect(res.status).toBe(403);
    }
    expect(database.db.select().from(feedReadStates).all()).toHaveLength(0);
  });

  it("zählt nur Beiträge anderer Profile, keine eigenen und keine Meldungen", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");

    for (const body of ["Eins", "Zwei", "Drei"]) {
      const res = await grill.request("/api/feed/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      expect(res.status).toBe(201);
    }
    database.db
      .insert(posts)
      .values({
        authorId: profileId("tom"),
        body: "Eigener",
        createdAt: FUTURE,
      })
      .run();
    database.db
      .insert(events)
      .values({
        type: "norm.created",
        actorId: profileId("grill"),
        subjectType: "norm",
        subjectId: 1,
        data: { ibsoId: "IBSO 1101", number: 1101, title: "Meldung" },
        createdAt: FUTURE,
      })
      .run();
    // Beiträge sind in Millisekunden gestempelt; Lesestand von Tom vor die Beiträge legen.
    database.db
      .insert(feedReadStates)
      .values({
        profileId: profileId("tom"),
        lastReadAt: "2000-01-01T00:00:00.000Z",
      })
      .run();

    expect(await unread(tom)).toBe(3);
    expect(await unread(grill)).toBe(1);
  });

  it("setzt den Lesestand beim Öffnen und zählt danach nur Neues", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grillId = profileId("grill");
    database.db
      .insert(posts)
      .values([
        { authorId: grillId, body: "A", createdAt: FUTURE },
        { authorId: grillId, body: "B", createdAt: FUTURE },
      ])
      .run();
    expect(await unread(tom)).toBe(2);

    const readRes = await tom.request("/api/feed/read", { method: "POST" });
    expect(readRes.status).toBe(200);
    expect(await readRes.json()).toEqual({ count: 2 });

    const stored = database.db
      .select()
      .from(feedReadStates)
      .where(eq(feedReadStates.profileId, profileId("tom")))
      .get();
    expect(stored?.lastReadAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);

    // Lesestand weit in die Zukunft schieben: danach zählen nur noch neuere Beiträge.
    database.db
      .update(feedReadStates)
      .set({ lastReadAt: "2999-06-01T00:00:00.000Z" })
      .where(eq(feedReadStates.profileId, profileId("tom")))
      .run();
    expect(await unread(tom)).toBe(0);
    database.db
      .insert(posts)
      .values({
        authorId: grillId,
        body: "C",
        createdAt: "2999-07-01T00:00:00.000Z",
      })
      .run();
    expect(await unread(tom)).toBe(1);
  });

  it("liefert bei zwölf Beiträgen die echte Zahl (Abzeichen kürzt auf 9+)", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grillId = profileId("grill");
    database.db
      .insert(posts)
      .values(
        Array.from({ length: 12 }, (_, i) => ({
          authorId: grillId,
          body: `P${i}`,
          createdAt: FUTURE,
        })),
      )
      .run();
    expect(await unread(tom)).toBe(12);
  });

  it("legt den Lesestand pro Profil getrennt ab", async () => {
    const app = createTestApp();
    const tom = await createAuthenticatedClient(app, "tom");
    const grill = await createAuthenticatedClient(app, "grill");
    await tom.request("/api/feed/read", { method: "POST" });
    const states = database.db.select().from(feedReadStates).all();
    expect(states.map((row) => row.profileId)).toEqual([profileId("tom")]);
    expect(await unread(grill)).toBe(0);
  });
});
