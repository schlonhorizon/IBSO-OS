import { zValidator } from "@hono/zod-validator";
import {
  createFeedPostSchema,
  toggleFeedReactionSchema,
  updateFeedPostSchema,
} from "@ibso/shared";
import { type Context, Hono } from "hono";
import type { AppEnv } from "../../core/app.ts";
import {
  createFeedPost,
  deleteFeedActivity,
  deleteFeedPost,
  FeedError,
  getFeedThread,
  listFeedActivity,
  listFeedPosts,
  toggleFeedReaction,
  updateFeedPost,
} from "./service.ts";

function parsePositiveInt(raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) {
    return Number.NaN;
  }
  return Number.parseInt(raw, 10);
}

function handleError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof FeedError) {
    return c.json(
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  }
  throw error;
}

export const router = new Hono<AppEnv>()
  .get("/posts", (c) => c.json(listFeedPosts(c.var.db, c.var.profile.id)))
  .get("/posts/:id", (c) => {
    try {
      const id = parsePositiveInt(c.req.param("id"));
      return c.json(getFeedThread(c.var.db, id, c.var.profile.id));
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post(
    "/posts",
    zValidator("json", createFeedPostSchema, (result, c) => {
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
    (c) => {
      try {
        const body = c.req.valid("json");
        const post = createFeedPost(
          c.var.db,
          c.var.profile.id,
          body,
          c.var.emit,
        );
        return c.json(post, 201);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .put(
    "/posts/:id",
    zValidator("json", updateFeedPostSchema, (result, c) => {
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
        const id = parsePositiveInt(c.req.param("id"));
        const body = c.req.valid("json");
        const { post, mentionIds } = updateFeedPost(
          c.var.db,
          id,
          c.var.profile,
          body,
        );
        await c.var.emit("feed.post_edited", {
          actorId: c.var.profile.id,
          subjectType: "post",
          subjectId: post.id,
          data: {
            postId: post.id,
            parentId: post.parentId,
            mentionIds,
          },
        });
        return c.json(post);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .delete("/posts/:id", async (c) => {
    try {
      const id = parsePositiveInt(c.req.param("id"));
      const deleted = deleteFeedPost(c.var.db, id, c.var.profile);
      await c.var.emit("feed.post_deleted", {
        actorId: c.var.profile.id,
        subjectType: "post",
        subjectId: deleted.id,
        data: {
          postId: deleted.id,
          parentId: deleted.parentId,
          authorId: deleted.authorId,
        },
      });
      return c.json({ ok: true as const, id: deleted.id });
    } catch (error) {
      return handleError(c, error);
    }
  })
  .post(
    "/posts/:id/reactions",
    zValidator("json", toggleFeedReactionSchema, (result, c) => {
      if (!result.success) {
        const issue = result.error.issues[0];
        return c.json(
          {
            error: {
              code: "validation_error" as const,
              message: issue?.message ?? "Unbekannte Reaktion.",
            },
          },
          400,
        );
      }
    }),
    async (c) => {
      try {
        const id = parsePositiveInt(c.req.param("id"));
        const { type } = c.req.valid("json");
        const result = toggleFeedReaction(c.var.db, id, c.var.profile.id, type);
        await c.var.emit("feed.reacted", {
          actorId: c.var.profile.id,
          subjectType: "post",
          subjectId: result.postId,
          data: {
            postId: result.postId,
            reaction: result.type,
            active: result.active,
          },
        });
        return c.json(result);
      } catch (error) {
        return handleError(c, error);
      }
    },
  )
  .get("/activity", (c) => {
    const rawLimit = c.req.query("limit");
    const limit = rawLimit ? parsePositiveInt(rawLimit) : 50;
    return c.json(listFeedActivity(c.var.db, Number.isNaN(limit) ? 50 : limit));
  })
  .delete("/activity/:id", async (c) => {
    try {
      const id = parsePositiveInt(c.req.param("id"));
      const deleted = deleteFeedActivity(c.var.db, id, c.var.profile);
      await c.var.emit("feed.activity_deleted", {
        actorId: c.var.profile.id,
        subjectType: "event",
        subjectId: deleted.id,
        data: {
          eventId: deleted.id,
          deletedType: deleted.type,
          deletedActorId: deleted.actorId,
          deletedSubjectType: deleted.subjectType,
          deletedSubjectId: deleted.subjectId,
        },
      });
      return c.json({ ok: true as const, id: deleted.id });
    } catch (error) {
      return handleError(c, error);
    }
  });
