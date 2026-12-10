import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { eq } from "drizzle-orm";
import { createApp } from "../src/core/app.ts";
import { hashPin, setStartPin } from "../src/core/auth/pins.ts";
import { initializeDatabase } from "../src/db/client.ts";
import { profiles } from "../src/db/schema.ts";

const pin = process.env.IBSO_E2E_START_PIN;
if (!pin) throw new Error("Die Test-PIN fehlt.");
const password = process.env.IBSO_E2E_BROWSER_PASSWORD;
if (!password) throw new Error("Das Browser-Testpasswort fehlt.");

const dir = mkdtempSync(join(tmpdir(), "ibso-os-e2e-"));
const { db, sqlite } = initializeDatabase(dir);
await setStartPin(db, "schlon", pin);
await setStartPin(db, "rudolf", pin);
db.update(profiles)
  .set({ pinHash: await hashPin(pin) })
  .where(eq(profiles.slug, "grill"))
  .run();
for (const [slug, name] of [
  ["desktop-test", "Desktop-Profil"],
  ["handy-test", "Handy-Profil"],
]) {
  db.insert(profiles)
    .values({
      slug,
      name,
      photo: "/team/tom.jpg",
      pinHash: await hashPin(pin),
      pinMustChange: true,
    })
    .run();
}
const app = createApp({
  db,
  sessionSecret: randomBytes(32).toString("hex"),
  webRoot: fileURLToPath(new URL("../../web/dist/", import.meta.url)),
  browserCredentials: { username: "ibso-e2e", password },
  dataDir: dir,
});
const server = serve({
  fetch: app.fetch,
  hostname: "127.0.0.1",
  port: Number(process.env.PORT),
});
process.on("SIGTERM", () => {
  server.close(() => {
    sqlite.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
