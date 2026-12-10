import { zValidator } from "@hono/zod-validator";
import { werkInputSchema, werkListQuerySchema } from "@ibso/shared";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../core/app.ts";
import {
  createWerk,
  getWerk,
  listWerke,
  readImage,
  setArchived,
  storeImage,
  updateWerk,
  WerkeError,
} from "./service.ts";

// Etwas Luft für die multipart-Hülle; die eigentliche Grenze (5 MB) prüft der Service.
const uploadBodyLimit = 6 * 1024 * 1024;

function handleError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof WerkeError) {
    return c.json(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  throw error;
}

function validation<T extends { success: boolean }>(
  result: T & { error?: { issues: { message: string }[] } },
  c: Context,
) {
  if (!result.success) {
    return c.json(
      {
        error: {
          code: "validation_error" as const,
          message: result.error?.issues[0]?.message ?? "Ungültige Eingabe.",
        },
      },
      400,
    );
  }
}

function parseId(c: Context<AppEnv>) {
  const raw = c.req.param("id") ?? "";
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  if (id < 1) {
    throw new WerkeError(404, "werk_not_found", "Werk nicht gefunden.");
  }
  return id;
}

export const router = new Hono<AppEnv>()
  .get("/", zValidator("query", werkListQuerySchema, validation), (c) =>
    c.json(listWerke(c.var.db, c.req.valid("query"))),
  )
  .post("/", zValidator("json", werkInputSchema, validation), async (c) => {
    try {
      const werk = createWerk(c.var.db, c.req.valid("json"), c.var.profile.id);
      await c.var.emit("werk.created", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: werk.id,
        data: { name: werk.name, status: werk.status },
      });
      return c.json(werk, 201);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get("/:id", (c) => {
    try {
      return c.json(getWerk(c.var.db, parseId(c)));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put("/:id", zValidator("json", werkInputSchema, validation), async (c) => {
    try {
      const werk = updateWerk(c.var.db, parseId(c), c.req.valid("json"));
      await c.var.emit("werk.updated", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: werk.id,
        data: { name: werk.name, status: werk.status },
      });
      return c.json(werk);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post("/:id/archive", async (c) => {
    try {
      const werk = setArchived(c.var.db, parseId(c), true);
      await c.var.emit("werk.archived", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: werk.id,
        data: { name: werk.name },
      });
      return c.json(werk);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post("/:id/restore", async (c) => {
    try {
      const werk = setArchived(c.var.db, parseId(c), false);
      await c.var.emit("werk.restored", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: werk.id,
        data: { name: werk.name },
      });
      return c.json(werk);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put(
    "/:id/image",
    bodyLimit({
      maxSize: uploadBodyLimit,
      onError: (c) =>
        c.json(
          {
            error: {
              code: "image_too_large",
              message: "Das Titelbild darf höchstens 5 MB groß sein.",
            },
          },
          413,
        ),
    }),
    async (c) => {
      try {
        const id = parseId(c);
        getWerk(c.var.db, id);
        let body: Record<string, unknown>;
        try {
          body = await c.req.parseBody();
        } catch {
          throw new WerkeError(
            400,
            "image_missing",
            "Bitte eine Bilddatei als Formularfeld „image“ senden.",
          );
        }
        const file = body.image;
        if (!(file instanceof File)) {
          throw new WerkeError(
            400,
            "image_missing",
            "Bitte eine Bilddatei als Formularfeld „image“ senden.",
          );
        }
        const werk = await storeImage(c.var.db, c.var.dataDir, id, file);
        await c.var.emit("werk.image_set", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: werk.id,
          data: { name: werk.name },
        });
        return c.json(werk);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .get("/:id/image", async (c) => {
    try {
      const image = await readImage(c.var.db, c.var.dataDir, parseId(c));
      return c.body(new Uint8Array(image.bytes), 200, {
        "Content-Type": image.type,
        "Content-Length": String(image.bytes.byteLength),
      });
    } catch (error) {
      return handleError(c, error);
    }
  });
