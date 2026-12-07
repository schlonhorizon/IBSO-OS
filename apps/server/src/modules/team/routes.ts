import { type SchemaOf, updateProfileDetailsSchema } from "@ibso/shared";
import {
  type Context,
  Hono,
  type MiddlewareHandler,
  type TypedResponse,
} from "hono";
import { validator } from "hono/validator";
import type { AppEnv } from "../../core/app.ts";
import {
  getTeamMemberBySlug,
  listTeamMembers,
  resolveEventActorId,
  TeamError,
  updateTeamMemberBySlug,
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

function getSessionProfileId(c: Context<AppEnv>): number | null {
  const maybeProfile = (c.var as { profile?: { id?: number } }).profile;
  return typeof maybeProfile?.id === "number" ? maybeProfile.id : null;
}

function handleError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof TeamError) {
    return c.json(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  throw error;
}

export const router = new Hono<AppEnv>()
  .get("/profiles", (c) => c.json(listTeamMembers(c.var.db)))
  .get("/profiles/:slug", (c) => {
    try {
      return c.json(getTeamMemberBySlug(c.var.db, c.req.param("slug")));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .put(
    "/profiles/:slug",
    validateJson(updateProfileDetailsSchema),
    async (c) => {
      try {
        const slug = c.req.param("slug");
        const body = c.req.valid("json");
        const { updated } = updateTeamMemberBySlug(c.var.db, slug, body);
        const actorId = resolveEventActorId(c.var.db, [
          getSessionProfileId(c),
          body.actorId,
          updated.id,
        ]);
        if (actorId !== null) {
          await c.var.emit("profile.updated", {
            actorId,
            subjectType: "profile",
            subjectId: updated.id,
            data: {
              slug: updated.slug,
              name: updated.name,
              personnelNumber: updated.personnelNumber,
              status: updated.status,
            },
          });
        }
        return c.json(updated);
      } catch (error) {
        return handleError(c, error);
      }
    },
  );
