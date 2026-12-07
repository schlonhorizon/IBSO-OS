import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./core/app.ts";
import { scheduleDailyBackups } from "./core/backups.ts";
import { initializeDatabase } from "./db/client.ts";

const isDevelopment = process.argv.includes("--dev");
const port = Number(process.env.PORT ?? (isDevelopment ? 4101 : 3000));
const hostname = isDevelopment
  ? "127.0.0.1"
  : (process.env.HOST ?? "127.0.0.1");
const dataDir =
  process.env.DATA_DIR ??
  (isDevelopment
    ? fileURLToPath(new URL("../data/", import.meta.url))
    : "/data");
const { sqlite, db } = initializeDatabase(dataDir);

if (
  Boolean(process.env.TEMP_BASIC_AUTH_USER) !==
  Boolean(process.env.TEMP_BASIC_AUTH_PASSWORD)
) {
  console.warn(
    "Warnung: TEMP_BASIC_AUTH_USER und TEMP_BASIC_AUTH_PASSWORD müssen beide gesetzt sein; der Passwortschutz ist deaktiviert.",
  );
}

const app = createApp({
  db,
  webRoot: isDevelopment
    ? undefined
    : fileURLToPath(new URL("../../web/dist/", import.meta.url)),
  username: process.env.TEMP_BASIC_AUTH_USER,
  password: process.env.TEMP_BASIC_AUTH_PASSWORD,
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
