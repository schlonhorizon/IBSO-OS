import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./core/app.ts";
import { readBrowserCredentials } from "./core/auth/basic.ts";
import { scheduleDailyBackups } from "./core/backups.ts";
import { databaseDirectory, initializeDatabase } from "./db/client.ts";

const isDevelopment = process.argv.includes("--dev");
const port = Number(process.env.PORT ?? (isDevelopment ? 4101 : 3000));
const hostname = isDevelopment
  ? "127.0.0.1"
  : (process.env.HOST ?? "127.0.0.1");
const browserCredentials = readBrowserCredentials(process.env);
const sessionSecret =
  process.env.SESSION_SECRET ??
  (isDevelopment ? randomBytes(32).toString("hex") : "");
if (Buffer.byteLength(sessionSecret) < 32) {
  throw new Error("SESSION_SECRET muss mindestens 32 Byte lang sein.");
}
const dataDir = databaseDirectory(isDevelopment);
const { sqlite, db } = initializeDatabase(dataDir);

const app = createApp({
  db,
  webRoot: isDevelopment
    ? undefined
    : fileURLToPath(new URL("../../web/dist/", import.meta.url)),
  sessionSecret,
  browserCredentials,
  dataDir,
});

const server = serve(
  { fetch: app.fetch, hostname, port },
  ({ address, port }) => {
    console.log(`IBSO-OS-Server lauscht auf ${address}:${port}.`);
  },
);
const backupTimer = scheduleDailyBackups(sqlite, dataDir);
server.once("close", () => {
  clearInterval(backupTimer);
  sqlite.close();
});
