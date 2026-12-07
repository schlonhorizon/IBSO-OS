import { zValidator } from "@hono/zod-validator";
import { updateProfileDetailsSchema } from "@ibso/shared";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../../core/app.ts";
import { sessionRequired } from "../../core/auth/session.ts";
import {
  getTeamMemberBySlug,
  listTeamMembers,
  resolveEventActorId,
  TeamError,
  updateTeamMemberBySlug,
} from "./service.ts";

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
    zValidator("json", updateProfileDetailsSchema, (result, c) => {
      if (!result.success) {
        const issue = result.error.issues[0];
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
    }),
    async (c) => {
      try {
        const sessionProfile = c.get("profile");
        const actorId = resolveEventActorId(c.var.db, sessionProfile?.id);
        if (actorId === null) {
          return c.json(sessionRequired(), 403);
        }

        const slug = c.req.param("slug");
        const body = c.req.valid("json");
        const { updated } = updateTeamMemberBySlug(c.var.db, slug, body);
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
        return c.json(updated);
      } catch (error) {
        return handleError(c, error);
      }
    },
  );
