import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./core/app.ts";

const isDevelopment = process.argv.includes("--dev");
const port = Number(process.env.PORT ?? (isDevelopment ? 4101 : 3000));
const hostname = isDevelopment
  ? "127.0.0.1"
  : (process.env.HOST ?? "127.0.0.1");

const app = createApp({
  webRoot: isDevelopment
    ? undefined
    : fileURLToPath(new URL("../../web/dist/", import.meta.url)),
  username: process.env.TEMP_BASIC_AUTH_USER,
  password: process.env.TEMP_BASIC_AUTH_PASSWORD,
});

serve({ fetch: app.fetch, hostname, port }, ({ address, port }) => {
  console.log(`IBSO-OS-Server lauscht auf ${address}:${port}.`);
});
