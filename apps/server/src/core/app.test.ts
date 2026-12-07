import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Ping } from "@ibso/shared";
import { hc } from "hono/client";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
} from "vitest";
import { createTestDatabase } from "../../test/database.ts";
import { type AppType, createApp } from "./app.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  database.sqlite.close();
});

function createTestApp(
  options: Omit<Parameters<typeof createApp>[0], "db"> = {},
) {
  return createApp({ ...options, db: database.db });
}

describe("API", () => {
  it("meldet den Status auf /healthz auch bei aktivem Passwortschutz", async () => {
    const app = createTestApp({ username: "test", password: randomUUID() });
    const response = await app.request("/healthz");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.has("WWW-Authenticate")).toBe(false);
  });

  it.each([
    {},
    { username: "test", password: "" },
    { username: "", password: randomUUID() },
  ])(
    "antwortet auf /api/ping ohne vollständige Zugangsdaten",
    async (options) => {
      const response = await createTestApp(options).request("/api/ping");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    },
  );

  it("stellt die Modulroute im typisierten Hono-Client bereit", async () => {
    const app = createTestApp();
    const client = hc<AppType>("http://localhost", {
      fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
        app.request(input, init),
    });
    const response = await client.api.ping.$get();
    const result = await response.json();

    expectTypeOf(result).toEqualTypeOf<Ping>();
    expect(result).toEqual({ status: "ok" });
  });
});

describe("Web-Auslieferung", () => {
  let webRoot: string;
  const index = "<!doctype html><title>IBSO-OS</title>";
  const username = "test";
  const password = randomUUID();
  const headers = { Authorization: `Basic ${btoa(`${username}:${password}`)}` };

  beforeAll(async () => {
    webRoot = await mkdtemp(join(tmpdir(), "ibso-os-web-"));
    await mkdir(join(webRoot, "assets"));
    await writeFile(join(webRoot, "index.html"), index);
    await writeFile(join(webRoot, "assets", "app.css"), "body {}");
    await writeFile(join(webRoot, "assets", "app-abcdefgh.js"), "export {};");
  });

  afterAll(() => rm(webRoot, { recursive: true, force: true }));

  it.each(["/", "/verzeichnis", "/assets/app.css", "/api/ping"])(
    "verlangt ein Browser-Passwort für %s",
    async (path) => {
      const app = createTestApp({ webRoot, username, password });
      const denied = await app.request(path);
      const invalid = await app.request(path, {
        headers: {
          Authorization: `Basic ${btoa(`${username}:${randomUUID()}`)}`,
        },
      });

      expect(denied.status).toBe(401);
      expect(denied.headers.get("WWW-Authenticate")).toContain(
        'Basic realm="IBSO-OS"',
      );
      expect(invalid.status).toBe(401);
      expect((await app.request(path, { headers })).status).toBe(200);
    },
  );

  it("liefert den SPA-Fallback mit strenger CSP und die vorhandenen Assets", async () => {
    const app = createTestApp({ webRoot });
    const page = await app.request("/norm/42");
    const css = await app.request("/assets/app.css");

    expect(page.status).toBe(200);
    expect(page.headers.get("Content-Type")).toContain("text/html");
    expect(await page.text()).toBe(index);
    const csp = page.headers.get("Content-Security-Policy");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    const scriptDirective = csp
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("script-src"));
    expect(scriptDirective).toBe("script-src 'self'");
    expect(css.headers.get("Content-Type")).toContain("text/css");
    expect(await css.text()).toBe("body {}");
  });

  it("liefert den SPA-Fallback auch für Pfade mit Punkten", async () => {
    const response = await createTestApp({ webRoot }).request("/norm/1101.1");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(index);
  });

  it("cached gehashte Assets dauerhaft und die SPA-Seite nicht", async () => {
    const app = createTestApp({ webRoot });
    const asset = await app.request("/assets/app-abcdefgh.js");
    expect(asset.headers.get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    for (const path of ["/", "/index.html", "/norm/1101.1"]) {
      expect((await app.request(path)).headers.get("Cache-Control")).toBe(
        "no-store",
      );
    }
    expect(
      (await app.request("/assets/app.css")).headers.get("Cache-Control"),
    ).toBeNull();
    expect(
      (await app.request("/assets/missing-abcdefgh.js")).headers.get(
        "Cache-Control",
      ),
    ).toBeNull();
  });

  it.each(["/api", "/api/unbekannt", "/assets/fehlt.css"])(
    "liefert für %s einen 404-Fehler ohne SPA-Fallback",
    async (path) => {
      const response = await createTestApp({ webRoot }).request(path);

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: "not_found", message: "Seite nicht gefunden." },
      });
    },
  );
});
