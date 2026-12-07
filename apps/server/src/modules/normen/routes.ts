import {
  createNormSchema,
  createSeriesSchema,
  type SchemaOf,
  updateGroupSchema,
  updateNormSchema,
  updateSeriesSchema,
} from "@ibso/shared";
import {
  type Context,
  Hono,
  type MiddlewareHandler,
  type TypedResponse,
} from "hono";
import { validator } from "hono/validator";
import type { AppEnv } from "../../core/app.ts";
import {
  buildExport,
  createNorm,
  createSeries,
  deleteNorm,
  deleteSeries,
  getNormById,
  listAuthors,
  listGroups,
  listNorms,
  listSeries,
  NormenError,
  previewNextNumber,
  renameGroup,
  updateNorm,
  updateSeries,
} from "./service.ts";

function validateJson<TOutput, TInput>(
  schema: SchemaOf<TOutput, TInput>,
): MiddlewareHandler<
  AppEnv,
  string,
  { in: { json: TInput }; out: { json: TOutput } },
  TypedResponse<
    { error: { code: "validation_error"; message: string } },
    400,
    "json"
  >
> {
  return validator("json", (value, c) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return c.json(
        {
          error: {
            code: "validation_error" as const,
            message: issue?.message ?? "Ungültige Eingabe.",
          },
        },
        400,
      );
    }
    return parsed.data;
  }) as unknown as MiddlewareHandler<
    AppEnv,
    string,
    { in: { json: TInput }; out: { json: TOutput } },
    TypedResponse<
      { error: { code: "validation_error"; message: string } },
      400,
      "json"
    >
  >;
}

function parseIntParam(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) {
    return Number.NaN;
  }
  return Number.parseInt(raw, 10);
}

function handleError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof NormenError) {
    return c.json(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  throw error;
}

export const router = new Hono<AppEnv>()
  .get("/authors", (c) => {
    const currentProfileId = c.var.profile.id;
    const authors = listAuthors(c.var.db);
    return c.json({ currentProfileId, authors });
  })
  .get("/groups", (c) => c.json(listGroups(c.var.db)))
  .put("/groups/:code", validateJson(updateGroupSchema), async (c) => {
    try {
      const code = parseIntParam(c.req.param("code"));
      const body = c.req.valid("json");
      const { group, previousTitle } = renameGroup(c.var.db, code, body.title);
      await c.var.emit("group.renamed", {
        actorId: c.var.profile.id,
        subjectType: "group",
        subjectId: group.code,
        data: {
          code: group.code,
          title: group.title,
          previousTitle,
        },
      });
      return c.json(group);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get("/series", (c) => c.json(listSeries(c.var.db)))
  .post("/series", validateJson(createSeriesSchema), async (c) => {
    try {
      const body = c.req.valid("json");
      const sessionProfileId = c.var.profile.id;
      const created = createSeries(c.var.db, body, sessionProfileId);
      await c.var.emit("series.created", {
        actorId: sessionProfileId,
        subjectType: "series",
        subjectId: created.code,
        data: {
          code: created.code,
          title: created.title,
        },
      });
      return c.json(created, 201);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put("/series/:code", validateJson(updateSeriesSchema), (c) => {
    try {
      const code = parseIntParam(c.req.param("code"));
      const body = c.req.valid("json");
      return c.json(updateSeries(c.var.db, code, body));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .delete("/series/:code", (c) => {
    try {
      const code = parseIntParam(c.req.param("code"));
      deleteSeries(c.var.db, code);
      return c.json({ ok: true });
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get("/norms", (c) => c.json(listNorms(c.var.db)))
  .get("/norms/:id", (c) => {
    try {
      const id = parseIntParam(c.req.param("id"));
      return c.json(getNormById(c.var.db, id));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get("/next", (c) => {
    try {
      const partOfParam = c.req.query("part_of");
      const seriesParam = c.req.query("series");
      const result = previewNextNumber(c.var.db, {
        partOf:
          partOfParam !== undefined ? parseIntParam(partOfParam) : undefined,
        seriesCode:
          seriesParam !== undefined ? parseIntParam(seriesParam) : undefined,
      });
      return c.json(result);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post("/norms", validateJson(createNormSchema), async (c) => {
    try {
      const body = c.req.valid("json");
      const sessionProfileId = c.var.profile.id;
      const created = createNorm(c.var.db, body, sessionProfileId);
      await c.var.emit("norm.created", {
        actorId: sessionProfileId,
        subjectType: "norm",
        subjectId: created.id,
        data: {
          number: created.number,
          part: created.part,
          ibsoId: created.ibsoId,
          seriesCode: created.seriesCode,
          title: created.title,
        },
      });
      return c.json(created, 201);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put("/norms/:id", validateJson(updateNormSchema), async (c) => {
    try {
      const id = parseIntParam(c.req.param("id"));
      const body = c.req.valid("json");
      const sessionProfileId = c.var.profile.id;
      const updated = updateNorm(c.var.db, id, body, sessionProfileId);
      await c.var.emit("norm.updated", {
        actorId: sessionProfileId,
        subjectType: "norm",
        subjectId: updated.id,
        data: {
          number: updated.number,
          part: updated.part,
          ibsoId: updated.ibsoId,
          seriesCode: updated.seriesCode,
          title: updated.title,
        },
      });
      return c.json(updated);
    } catch (error) {
      return handleError(c, error);
    }
  })
  .delete("/norms/:id", async (c) => {
    try {
      const id = parseIntParam(c.req.param("id"));
      const deleted = deleteNorm(c.var.db, id);
      await c.var.emit("norm.deleted", {
        actorId: c.var.profile.id,
        subjectType: "norm",
        subjectId: deleted.id,
        data: {
          number: deleted.number,
          part: deleted.part,
          ibsoId: deleted.ibsoId,
          seriesCode: deleted.seriesCode,
          title: deleted.title,
        },
      });
      return c.json({ ok: true });
    } catch (error) {
      return handleError(c, error);
    }
  })
  .get("/export", (c) => {
    const payload = buildExport(c.var.db);
    const date = new Date().toISOString().slice(0, 10);
    c.header(
      "Content-Disposition",
      `attachment; filename="ibso-export-${date}.json"`,
    );
    c.header("Cache-Control", "no-store");
    return c.body(JSON.stringify(payload, null, 2), 200, {
      "Content-Type": "application/json; charset=utf-8",
    });
  });
