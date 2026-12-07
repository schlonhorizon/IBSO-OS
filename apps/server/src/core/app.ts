import { extname } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import type { Ping } from "@ibso/shared";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { secureHeaders } from "hono/secure-headers";
import { modules } from "../modules.ts";

interface AppOptions {
  webRoot?: string;
  username?: string;
  password?: string;
}

export function createApp({ webRoot, username, password }: AppOptions = {}) {
  const app = new Hono()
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

  const api = new Hono().get("/ping", (c) =>
    c.json({ status: "ok" } satisfies Ping),
  );
  for (const { id, router } of modules) {
    api.route(`/${id}`, router);
  }

  const routes = app.route("/api", api);
  routes.notFound((c) =>
    c.json(
      { error: { code: "not_found", message: "Seite nicht gefunden." } },
      404,
    ),
  );
  routes.use("/api/*", async (c) => c.notFound());

  if (webRoot) {
    const index = serveStatic({ root: webRoot, path: "index.html" });
    routes.use("*", serveStatic({ root: webRoot }), async (c, next) => {
      if (c.req.path.startsWith("/assets/") || extname(c.req.path)) {
        return c.notFound();
      }

      return index(c, next);
    });
  }

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
