import { randomInt, randomUUID } from "node:crypto";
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
import { seedProfiles } from "../db/seed.ts";
import { type AppType, createApp } from "./app.ts";
import { setStartPin } from "./auth/pins.ts";

let database: ReturnType<typeof createTestDatabase>;

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  database.sqlite.close();
});

function createTestApp(
  options: Pick<Parameters<typeof createApp>[0], "webRoot"> = {},
) {
  return createApp({
    ...options,
    db: database.db,
    sessionSecret: randomUUID(),
  });
}

async function authenticate(app: ReturnType<typeof createTestApp>) {
  const client = hc<AppType>("http://localhost", {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) =>
      app.request(input, init),
  });
  seedProfiles(database.db);
  const pin = randomInt(10000).toString().padStart(4, "0");
  const personalPin = ((Number(pin) + 1) % 10000).toString().padStart(4, "0");
  await setStartPin(database.db, "tom", pin);
  const loggedIn = await client.api.auth.login.$post({
    json: { slug: "tom", pin },
  });
  expect(loggedIn.status).toBe(200);
  const cookie = loggedIn.headers.get("set-cookie")?.split(";")[0] ?? "";
  const changed = await client.api.auth.pin.$post(
    { json: { pin: personalPin } },
    { headers: { cookie } },
  );
  expect(changed.status).toBe(200);
  return { client, headers: { cookie } };
}

describe("API", () => {
  it("meldet den Status auf /healthz ohne Sitzung", async () => {
    const app = createTestApp();
    const response = await app.request("/healthz");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.has("WWW-Authenticate")).toBe(false);
  });

  it.each(["/api", "/api/ping", "/api/unbekannt"])(
    "schützt %s ohne Sitzung",
    async (path) => {
      const response = await createTestApp().request(path);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: { code: "unauthorized", message: "Anmeldung erforderlich." },
      });
      expect(response.headers.has("WWW-Authenticate")).toBe(false);
    },
  );

  it("stellt die Modulroute im typisierten Hono-Client bereit", async () => {
    const { client, headers } = await authenticate(createTestApp());
    const response = await client.api.ping.$get(undefined, { headers });
    const result = await response.json();

    expectTypeOf(result).toEqualTypeOf<Ping>();
    expect(result).toEqual({ status: "ok" });
  });
});

describe("Web-Auslieferung", () => {
  let webRoot: string;
  const index = "<!doctype html><title>IBSO-OS</title>";

  beforeAll(async () => {
    webRoot = await mkdtemp(join(tmpdir(), "ibso-os-web-"));
    await mkdir(join(webRoot, "assets"));
    await writeFile(join(webRoot, "index.html"), index);
    await writeFile(join(webRoot, "assets", "app.css"), "body {}");
    await writeFile(join(webRoot, "assets", "app-abcdefgh.js"), "export {};");
  });

  afterAll(() => rm(webRoot, { recursive: true, force: true }));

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
      const app = createTestApp({ webRoot });
      const { headers } = await authenticate(app);
      const response = await app.request(path, { headers });

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: "not_found", message: "Seite nicht gefunden." },
      });
    },
  );
});
