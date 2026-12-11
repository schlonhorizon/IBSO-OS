import { zValidator } from "@hono/zod-validator";
import type { Werk, WerkStatus } from "@ibso/shared";
import {
  werkCapacityQuerySchema,
  werkDeliveryInputSchema,
  werkInputSchema,
  werkListQuerySchema,
  werkModeInputSchema,
  werkPlanInputSchema,
  werkPositionInputSchema,
  werkPositionUpdateSchema,
  werkPowerInputSchema,
} from "@ibso/shared";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppEnv } from "../../core/app.ts";
import { enablePlanMode, savePlan, unlinkPlan } from "./plan.ts";
import {
  addDelivery,
  addPosition,
  deleteDelivery,
  deletePosition,
  getCapacity,
  getRecipe,
  setPower,
  updateDelivery,
  updatePosition,
} from "./recipe.ts";
import {
  createWerk,
  getWerk,
  listRecentCommissionings,
  listWerke,
  readImage,
  setArchived,
  storeImage,
  updateWerk,
  WerkeError,
  wasCommissioned,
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

/**
 * Löst die Inbetriebnahme genau einmal pro Werk aus: nur beim Wechsel auf
 * „In Betrieb“ und nur, wenn das Protokoll noch keine Inbetriebnahme kennt.
 * Prüfung und Speichern laufen ohne Unterbrechung (kein `await` dazwischen).
 */
function announceCommissioning(
  c: Context<AppEnv>,
  werk: Werk,
  previous: WerkStatus | null,
) {
  if (werk.status !== "in_betrieb" || previous === "in_betrieb") return;
  if (wasCommissioned(c.var.db, werk.id)) return;
  c.var.emit("werk.commissioned", {
    actorId: c.var.profile.id,
    subjectType: "werk",
    subjectId: werk.id,
    data: {
      name: werk.name,
      responsibleId: werk.responsible?.id ?? null,
    },
  });
}

/** So lange zeigt die Daten-Tafel „Neu in Betrieb“ eine Inbetriebnahme. */
const COMMISSIONING_WINDOW_HOURS = 48;

function parseId(c: Context<AppEnv>) {
  const raw = c.req.param("id") ?? "";
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  if (id < 1) {
    throw new WerkeError(404, "werk_not_found", "Werk nicht gefunden.");
  }
  return id;
}

function parseSubId(
  c: Context<AppEnv>,
  name: string,
  code: string,
  message: string,
) {
  const raw = c.req.param(name) ?? "";
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  if (id < 1) throw new WerkeError(404, code, message);
  return id;
}

const parsePositionId = (c: Context<AppEnv>) =>
  parseSubId(c, "pid", "position_not_found", "Rezept-Position nicht gefunden.");
const parseDeliveryId = (c: Context<AppEnv>) =>
  parseSubId(c, "lid", "delivery_not_found", "Lieferung nicht gefunden.");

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
      announceCommissioning(c, werk, null);
      return c.json(werk, 201);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get(
    "/kapazitaet",
    zValidator("query", werkCapacityQuerySchema, validation),
    (c) =>
      c.json(
        getCapacity(c.var.db, c.req.valid("query").includePlanned === "true"),
      ),
  )
  .get("/inbetriebnahmen", (c) =>
    c.json(listRecentCommissionings(c.var.db, COMMISSIONING_WINDOW_HOURS)),
  )
  .get("/:id", (c) => {
    try {
      return c.json(getWerk(c.var.db, parseId(c)));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put("/:id", zValidator("json", werkInputSchema, validation), async (c) => {
    try {
      const id = parseId(c);
      const previous = getWerk(c.var.db, id).status;
      const werk = updateWerk(c.var.db, id, c.req.valid("json"));
      announceCommissioning(c, werk, previous);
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
  })
  .get("/:id/rezept", (c) => {
    try {
      return c.json(getRecipe(c.var.db, parseId(c)));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put(
    "/:id/modus",
    zValidator("json", werkModeInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const { mode } = c.req.valid("json");
        if (mode === "plan") enablePlanMode(c.var.db, id);
        else unlinkPlan(c.var.db, id);
        await c.var.emit("werk.recipe_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: { change: mode === "plan" ? "mode_plan" : "plan_unlinked" },
        });
        return c.json(getRecipe(c.var.db, id));
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .put(
    "/:id/plan",
    zValidator("json", werkPlanInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const input = c.req.valid("json");
        const saved = savePlan(c.var.db, id, input);
        await c.var.emit("werk.recipe_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: { change: "plan_synced", planId: input.planId },
        });
        return c.json(saved);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .delete("/:id/plan", async (c) => {
    try {
      const id = parseId(c);
      unlinkPlan(c.var.db, id);
      await c.var.emit("werk.recipe_changed", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: id,
        data: { change: "plan_unlinked" },
      });
      return c.json(getRecipe(c.var.db, id));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put(
    "/:id/strom",
    zValidator("json", werkPowerInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        setPower(c.var.db, id, c.req.valid("json"));
        await c.var.emit("werk.recipe_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: { change: "power" },
        });
        return c.json(getRecipe(c.var.db, id));
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .post(
    "/:id/positionen",
    zValidator("json", werkPositionInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const input = c.req.valid("json");
        const position = addPosition(c.var.db, id, input);
        await c.var.emit("werk.recipe_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: {
            change: "position_added",
            kind: position.kind,
            product: position.product,
          },
        });
        return c.json(getRecipe(c.var.db, id), 201);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .put(
    "/:id/positionen/:pid",
    zValidator("json", werkPositionUpdateSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const position = updatePosition(
          c.var.db,
          id,
          parsePositionId(c),
          c.req.valid("json"),
        );
        await c.var.emit("werk.recipe_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: {
            change: "position_updated",
            kind: position.kind,
            product: position.product,
          },
        });
        return c.json(getRecipe(c.var.db, id));
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .delete("/:id/positionen/:pid", async (c) => {
    try {
      const id = parseId(c);
      deletePosition(c.var.db, id, parsePositionId(c));
      await c.var.emit("werk.recipe_changed", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: id,
        data: { change: "position_removed" },
      });
      return c.json(getRecipe(c.var.db, id));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post(
    "/:id/lieferungen",
    zValidator("json", werkDeliveryInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const { row, warning } = addDelivery(c.var.db, id, c.req.valid("json"));
        await c.var.emit("werk.delivery_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: {
            change: "added",
            fromWerkId: row.fromWerkId,
            product: row.product,
          },
        });
        return c.json({ id: row.id, warning }, 201);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .put(
    "/:id/lieferungen/:lid",
    zValidator("json", werkDeliveryInputSchema, validation),
    async (c) => {
      try {
        const id = parseId(c);
        const { row, warning } = updateDelivery(
          c.var.db,
          id,
          parseDeliveryId(c),
          c.req.valid("json"),
        );
        await c.var.emit("werk.delivery_changed", {
          actorId: c.var.profile.id,
          subjectType: "werk",
          subjectId: id,
          data: {
            change: "updated",
            fromWerkId: row.fromWerkId,
            product: row.product,
          },
        });
        return c.json({ id: row.id, warning });
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .delete("/:id/lieferungen/:lid", async (c) => {
    try {
      const id = parseId(c);
      deleteDelivery(c.var.db, id, parseDeliveryId(c));
      await c.var.emit("werk.delivery_changed", {
        actorId: c.var.profile.id,
        subjectType: "werk",
        subjectId: id,
        data: { change: "removed" },
      });
      return c.json({ deleted: true });
    } catch (error) {
      return handleError(c, error);
    }
  });
