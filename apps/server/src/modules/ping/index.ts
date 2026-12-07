import type { Ping } from "@ibso/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../core/app.ts";
import type { ServerModule } from "../../modules.ts";

export const router = new Hono<AppEnv>().get("/", (c) =>
  c.json({ status: "ok" } satisfies Ping),
);

export const manifest = {
  id: "ping",
  subscriptions: {},
} satisfies ServerModule;
