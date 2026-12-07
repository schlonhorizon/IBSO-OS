import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

describe("API", () => {
  it("meldet den Status auf /healthz auch bei aktivem Passwortschutz", async () => {
    const app = createApp({ username: "test", password: randomUUID() });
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
      const response = await createApp(options).request("/api/ping");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ok" });
    },
  );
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
  });

  afterAll(() => rm(webRoot, { recursive: true, force: true }));

  it.each(["/", "/verzeichnis", "/assets/app.css", "/api/ping"])(
    "verlangt ein Browser-Passwort für %s",
    async (path) => {
      const app = createApp({ webRoot, username, password });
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
    const app = createApp({ webRoot });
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

  it.each(["/api", "/api/unbekannt", "/assets/fehlt.css"])(
    "liefert für %s einen 404-Fehler ohne SPA-Fallback",
    async (path) => {
      const response = await createApp({ webRoot }).request(path);

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: "not_found", message: "Seite nicht gefunden." },
      });
    },
  );
});
