import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { secureHeaders } from "hono/secure-headers";
import type { AppDatabase } from "../db/client.ts";
import * as ping from "../modules/ping/index.ts";
import { createEventEmitter } from "./events.ts";

export type AppEnv = {
  Variables: { emit: ReturnType<typeof createEventEmitter> };
};

interface AppOptions {
  db: AppDatabase;
  webRoot?: string;
  username?: string;
  password?: string;
}

export function createApp({ db, webRoot, username, password }: AppOptions) {
  const app = new Hono<AppEnv>()
    .use(
      "*",
      secureHeaders({
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
        },
      }),
    )
    .get("/healthz", (c) => c.json({ status: "ok" }));

  if (username && password) {
    app.use(
      "*",
      basicAuth({
        username,
        password,
        realm: "IBSO-OS",
        invalidUserMessage: {
          error: {
            code: "unauthorized",
            message: "Anmeldung erforderlich.",
          },
        },
      }),
    );
  }

  const emit = createEventEmitter(db);
  const routes = app
    .use("/api/*", async (c, next) => {
      c.set("emit", emit);
      await next();
    })
    .route("/api/ping", ping.router);
  routes.notFound((c) =>
    c.json(
      { error: { code: "not_found", message: "Seite nicht gefunden." } },
      404,
    ),
  );
  routes.use("/api/*", async (c) => c.notFound());

  if (webRoot) {
    const index = serveStatic({ root: webRoot, path: "index.html" });
    const files = serveStatic({ root: webRoot });
    routes.use("*", async (c, next) => {
      await next();
      if (
        c.res.ok &&
        c.res.headers.get("Content-Type")?.includes("text/html")
      ) {
        c.header("Cache-Control", "no-store");
      } else if (
        c.res.ok &&
        c.req.path.startsWith("/assets/") &&
        /-[\w-]{8,}\.[^/]+$/.test(c.req.path)
      ) {
        c.header("Cache-Control", "public, max-age=31536000, immutable");
      }
    });
    routes.use("*", files, async (c, next) => {
      if (c.req.path === "/assets" || c.req.path.startsWith("/assets/")) {
        return c.notFound();
      }

      return index(c, next);
    });
  }

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
