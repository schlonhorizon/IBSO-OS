import { serveStatic } from "@hono/node-server/serve-static";
import type { SessionProfile } from "@ibso/shared";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { AppDatabase } from "../db/client.ts";
import * as coins from "../modules/coins/index.ts";
import * as feed from "../modules/feed/index.ts";
import * as normen from "../modules/normen/index.ts";
import * as ping from "../modules/ping/index.ts";
import * as planer from "../modules/planer/index.ts";
import * as spielstand from "../modules/spielstand/index.ts";
import * as team from "../modules/team/index.ts";
import * as werke from "../modules/werke/index.ts";
import type { BrowserCredentials } from "./auth/basic.ts";
import {
  adminAuthRoutes,
  publicAuthRoutes,
  sessionRoutes,
} from "./auth/routes.ts";
import {
  authError,
  createSessionAuth,
  requirePersonalPin,
} from "./auth/session.ts";
import { createEventEmitter } from "./events.ts";

export type AppEnv = {
  Variables: {
    db: AppDatabase;
    emit: ReturnType<typeof createEventEmitter>;
    dataDir: string;
    profile: SessionProfile;
    sessionId: string;
  };
};

interface AppOptions {
  db: AppDatabase;
  webRoot?: string;
  sessionSecret: string;
  browserCredentials?: BrowserCredentials;
  /** Persistentes Datenverzeichnis (Standard: `DATA_DIR` oder `/data`). */
  dataDir?: string;
}

export function createApp({
  db,
  webRoot,
  sessionSecret,
  browserCredentials,
  dataDir = process.env.DATA_DIR ?? "/data",
}: AppOptions) {
  const app = new Hono<AppEnv>()
    .use(
      "*",
      secureHeaders({
        contentSecurityPolicy: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", "blob:"],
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

  if (browserCredentials) {
    app.use(
      "*",
      basicAuth({
        ...browserCredentials,
        realm: "IBSO-OS",
        invalidUserMessage: authError(
          "unauthorized",
          "Browser-Anmeldedaten erforderlich.",
        ),
      }),
    );
  }

  const auth = createSessionAuth(db, sessionSecret);
  const emit = createEventEmitter(db);
  const routes = app
    .use("/api/*", async (c, next) => {
      c.header("Cache-Control", "no-store");
      if (
        c.req.method !== "GET" &&
        c.req.method !== "HEAD" &&
        ["cross-site", "same-site"].includes(
          c.req.header("Sec-Fetch-Site") ?? "",
        )
      ) {
        return c.json(
          authError("forbidden", "Diese Anfrage ist nur aus IBSO-OS erlaubt."),
          403,
        );
      }
      c.set("db", db);
      c.set("dataDir", dataDir);
      c.set("emit", emit);
      await next();
    })
    .route("/api/auth", publicAuthRoutes(db, auth))
    .use("/api/*", auth.requireSession)
    .route("/api/auth", sessionRoutes(db, auth))
    .route("/api/auth/admin", adminAuthRoutes(db))
    .use("/api/*", requirePersonalPin)
    .route("/api/ping", ping.router)
    .route("/api/normen", normen.router)
    .route("/api/team", team.router)
    .route("/api/feed", feed.router)
    .route("/api/coins", coins.router)
    .route("/api/planer", planer.router)
    .route("/api/spielstand", spielstand.router)
    .route("/api/werke", werke.router);
  routes.onError((error, c) => {
    if (error instanceof HTTPException) {
      if (error.status === 401) return error.getResponse();
      if (error.status === 400) {
        return c.json(
          authError(
            "invalid_input",
            "Die Anfrage konnte nicht gelesen werden.",
          ),
          400,
        );
      }
    }
    console.error("Interner Serverfehler.", error.name);
    return c.json(authError("internal_error", "Interner Serverfehler."), 500);
  });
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
        const scope = browserCredentials ? "private" : "public";
        c.header("Cache-Control", `${scope}, max-age=31536000, immutable`);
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
