import { randomInt, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../../../test/database.ts";
import { createApp } from "../../core/app.ts";
import { hashPin } from "../../core/auth/pins.ts";
import { events, profiles } from "../../db/schema.ts";
import { seedProfiles } from "../../db/seed.ts";
import { detectImageType, mediaDirectory } from "./service.ts";

const pin = randomInt(10000).toString().padStart(4, "0");
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
]);
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const webp = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50,
]);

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
  dataDir = mkdtempSync(join(tmpdir(), "werke-test-"));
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
  const { profile } = await response.json();
  const request = (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Cookie", cookie);
    if (typeof init.body === "string") {
      headers.set("Content-Type", "application/json");
    }
    return app.request(`/api/werke${path}`, { ...init, headers });
  };
  return { request, profile };
}

type Session = Awaited<ReturnType<typeof login>>;

const json = (body: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(body),
});

async function createWerk(session: Session, extra: object = {}) {
  const response = await session.request(
    "",
    json({ name: "Werk Nord", ...extra }),
  );
  expect(response.status).toBe(201);
  return response.json();
}

function upload(
  bytes: Uint8Array | string,
  name = "bild.png",
  type = "image/png",
) {
  const form = new FormData();
  form.set("image", new File([bytes as BlobPart], name, { type }));
  return { method: "PUT", body: form } satisfies RequestInit;
}

describe("Werke-API", () => {
  it("verlangt für jede Route eine Profilsitzung", async () => {
    for (const [method, path] of [
      ["GET", ""],
      ["POST", ""],
      ["GET", "/1"],
      ["PUT", "/1"],
      ["POST", "/1/archive"],
      ["POST", "/1/restore"],
      ["PUT", "/1/image"],
      ["GET", "/1/image"],
    ]) {
      const response = await app.request(`/api/werke${path}`, { method });
      expect(response.status, `${method} ${path}`).toBe(403);
      expect(await response.json()).toMatchObject({
        error: { code: "session_required" },
      });
    }
  });

  it("legt ein Werk an und liefert es in Liste und Detail", async () => {
    const session = await login("grill");
    const werk = await createWerk(session, {
      description: "Eisenplatten",
      status: "im_bau",
      responsibleId: session.profile.id,
    });
    expect(werk).toMatchObject({
      name: "Werk Nord",
      status: "im_bau",
      imageUrl: null,
      archivedAt: null,
      responsible: { id: session.profile.id },
      createdBy: { id: session.profile.id },
    });
    const list = await (await session.request("")).json();
    expect(list).toHaveLength(1);
    const detail = await session.request(`/${werk.id}`);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      id: werk.id,
      name: "Werk Nord",
    });
    expect(
      database.db
        .select()
        .from(events)
        .all()
        .map((e) => e.type),
    ).toContain("werk.created");
  });

  it("weist ungültige Eingaben auf Deutsch ab", async () => {
    const session = await login();
    for (const body of [
      { name: "   " },
      { name: "x".repeat(81) },
      { name: "Werk", status: "kaputt" },
      { name: "Werk", responsibleId: -3 },
    ]) {
      const response = await session.request("", json(body));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("validation_error");
    }
    const missing = await session.request(
      "",
      json({ name: "Werk", responsibleId: 9999 }),
    );
    expect(missing.status).toBe(400);
    expect((await missing.json()).error.code).toBe("responsible_not_found");
  });

  it("lässt jedes Profil ein fremdes Werk bearbeiten", async () => {
    const author = await login("tom");
    const werk = await createWerk(author);
    const editor = await login("grill");
    const response = await editor.request(`/${werk.id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: "Werk Süd",
        description: "Neu",
        status: "in_betrieb",
        responsibleId: null,
      }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: "Werk Süd",
      status: "in_betrieb",
      createdBy: { id: author.profile.id },
    });
    const invalid = await editor.request(`/${werk.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: "" }),
    });
    expect(invalid.status).toBe(400);
    const unknown = await editor.request("/999", {
      method: "PUT",
      body: JSON.stringify({ name: "X" }),
    });
    expect(unknown.status).toBe(404);
  });

  it("liefert 404 für unbekannte oder ungültige IDs", async () => {
    const session = await login();
    for (const path of ["/999", "/abc", "/0", "/999/image"]) {
      const response = await session.request(path);
      expect(response.status, path).toBe(404);
    }
    expect(
      (await session.request("/999/archive", { method: "POST" })).status,
    ).toBe(404);
    expect(
      (await session.request("/999/restore", { method: "POST" })).status,
    ).toBe(404);
    expect((await session.request("/999/image", upload(png))).status).toBe(404);
  });

  it("archiviert und stellt wieder her, mit Filter", async () => {
    const session = await login();
    const werk = await createWerk(session);
    await createWerk(session, { name: "Werk Ost" });
    const archived = await session.request(`/${werk.id}/archive`, {
      method: "POST",
    });
    expect(archived.status).toBe(200);
    expect((await archived.json()).archivedAt).not.toBeNull();
    expect(await (await session.request("")).json()).toHaveLength(1);
    expect(
      await (await session.request("?archived=include")).json(),
    ).toHaveLength(2);
    const restored = await session.request(`/${werk.id}/restore`, {
      method: "POST",
    });
    expect((await restored.json()).archivedAt).toBeNull();
    expect(await (await session.request("")).json()).toHaveLength(2);
    expect((await session.request("?archived=alle")).status).toBe(400);
  });

  it("filtert nach Status und sucht im Namen", async () => {
    const session = await login();
    await createWerk(session, { name: "Eisenwerk", status: "geplant" });
    await createWerk(session, { name: "Kupferhütte", status: "in_betrieb" });
    await createWerk(session, { name: "Rate 100%", status: "in_betrieb" });
    const names = async (query: string) =>
      (await (await session.request(query)).json()).map(
        (w: { name: string }) => w.name,
      );
    expect(await names("?status=in_betrieb")).toEqual([
      "Kupferhütte",
      "Rate 100%",
    ]);
    expect(await names("?q=EISEN")).toEqual(["Eisenwerk"]);
    expect(await names("?q=%25")).toEqual(["Rate 100%"]);
    expect(await names("?q=_")).toEqual([]);
    expect(await names("?q=hütte&status=geplant")).toEqual([]);
    expect((await session.request("?status=kaputt")).status).toBe(400);
  });

  it("speichert ein Titelbild unter generiertem Namen und liefert es aus", async () => {
    const session = await login();
    const werk = await createWerk(session);
    expect((await session.request(`/${werk.id}/image`)).status).toBe(404);
    const response = await session.request(
      `/${werk.id}/image`,
      upload(png, "../../etc/passwd.png"),
    );
    expect(response.status).toBe(200);
    const updated = await response.json();
    expect(updated.imageUrl).toMatch(
      new RegExp(`^/api/werke/${werk.id}/image\\?v=`),
    );
    expect(JSON.stringify(updated)).not.toContain(dataDir);
    const stored = readdirSync(mediaDirectory(dataDir));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatch(/^[0-9a-f-]{36}\.png$/);
    const image = await session.request(`/${werk.id}/image`);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(png);
  });

  it("ersetzt das Titelbild und räumt die alte Datei weg", async () => {
    const session = await login();
    const werk = await createWerk(session);
    await session.request(`/${werk.id}/image`, upload(png));
    const [first] = readdirSync(mediaDirectory(dataDir));
    await session.request(
      `/${werk.id}/image`,
      upload(jpeg, "a.jpg", "image/jpeg"),
    );
    const remaining = readdirSync(mediaDirectory(dataDir));
    expect(remaining).toHaveLength(1);
    expect(remaining[0]).not.toBe(first);
    expect(existsSync(join(mediaDirectory(dataDir), first ?? ""))).toBe(false);
    const image = await session.request(`/${werk.id}/image`);
    expect(image.headers.get("content-type")).toBe("image/jpeg");
    await session.request(
      `/${werk.id}/image`,
      upload(webp, "a.webp", "image/webp"),
    );
    expect(
      (await session.request(`/${werk.id}/image`)).headers.get("content-type"),
    ).toBe("image/webp");
  });

  it("lehnt falsche Dateien mit deutscher Meldung ab", async () => {
    const session = await login();
    const werk = await createWerk(session);
    const text = await session.request(
      `/${werk.id}/image`,
      upload("<svg></svg>", "bild.png", "image/png"),
    );
    expect(text.status).toBe(400);
    expect(await text.json()).toEqual({
      error: {
        code: "image_type_invalid",
        message: "Nur JPEG-, PNG- und WebP-Bilder sind zulässig.",
      },
    });
    const empty = await session.request(`/${werk.id}/image`, upload(""));
    expect(empty.status).toBe(400);
    expect((await empty.json()).error.code).toBe("image_empty");
    const noField = await session.request(`/${werk.id}/image`, {
      method: "PUT",
      body: new FormData(),
    });
    expect(noField.status).toBe(400);
    expect((await noField.json()).error.code).toBe("image_missing");
    const noForm = await session.request(`/${werk.id}/image`, {
      method: "PUT",
      body: "x",
    });
    expect(noForm.status).toBe(400);
    expect(existsSync(mediaDirectory(dataDir))).toBe(false);
  });

  it("lehnt zu große Dateien ab", async () => {
    const session = await login();
    const werk = await createWerk(session);
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(png);
    const response = await session.request(`/${werk.id}/image`, upload(big));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: {
        code: "image_too_large",
        message: "Das Titelbild darf höchstens 5 MB groß sein.",
      },
    });
    const huge = new Uint8Array(7 * 1024 * 1024);
    huge.set(png);
    const rejected = await session.request(`/${werk.id}/image`, upload(huge));
    expect(rejected.status).toBe(413);
    expect(existsSync(mediaDirectory(dataDir))).toBe(false);
    const ok = new Uint8Array(5 * 1024 * 1024);
    ok.set(png);
    expect(
      (await session.request(`/${werk.id}/image`, upload(ok))).status,
    ).toBe(200);
  });

  it("erkennt Bildtypen nur am Inhalt", () => {
    expect(detectImageType(png)).toBe("image/png");
    expect(detectImageType(jpeg)).toBe("image/jpeg");
    expect(detectImageType(webp)).toBe("image/webp");
    expect(detectImageType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});
