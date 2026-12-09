import { zValidator } from "@hono/zod-validator";
import {
  activeLoginEffectSchema,
  adjustmentSchema,
  loginEffectEnabledSchema,
  purchaseSchema,
  tafelUpdateSchema,
  transferSchema,
  visibilitySchema,
} from "@ibso/shared";
import { Hono } from "hono";
import type { AppEnv } from "../../core/app.ts";
import { authError } from "../../core/auth/session.ts";
import {
  acknowledgeTransferNotices,
  adjustCoins,
  CoinError,
  claimLoginEffect,
  equipItem,
  purchaseItem,
  readAccount,
  readBoard,
  readShop,
  readTransferNotices,
  reportVisibility,
  setActiveLoginEffect,
  setLoginEffectEnabled,
  transferCoins,
  updateSpotlightTafel,
} from "./service.ts";

function validateJson<T extends Parameters<typeof zValidator>[1]>(schema: T) {
  return zValidator("json", schema, (result, c) => {
    if (!result.success) {
      const issue = result.error.issues[0];
      return c.json(
        authError(
          "invalid_input",
          issue?.message ?? "Bitte prüfe deine Eingaben.",
        ),
        400,
      );
    }
  });
}

export const router = new Hono<AppEnv>()
  .onError((error, c) => {
    if (error instanceof CoinError) {
      return c.json(authError(error.code, error.message), error.status);
    }
    throw error;
  })
  .get("/profiles/:slug", (c) =>
    c.json(
      readAccount(
        c.var.db,
        c.req.param("slug"),
        c.var.profile,
        c.var.sessionId,
      ),
    ),
  )
  .get("/notices", (c) =>
    c.json(readTransferNotices(c.var.db, c.var.profile.id)),
  )
  .post("/notices/ack", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const upTo =
      typeof body === "object" && body !== null && "upTo" in body
        ? body.upTo
        : null;
    if (typeof upTo !== "number" || !Number.isSafeInteger(upTo) || upTo < 0) {
      return c.json(
        authError("invalid_input", "Ungültige Meldungsnummer."),
        400,
      );
    }
    return c.json(acknowledgeTransferNotices(c.var.db, c.var.profile.id, upTo));
  })
  .get("/board", (c) => c.json(readBoard(c.var.db)))
  .get("/shop", (c) => c.json(readShop(c.var.db, c.var.profile.id)))
  .post("/shop/:itemId", validateJson(purchaseSchema), (c) => {
    const body = c.req.valid("json");
    return c.json(
      purchaseItem(c.var.db, c.var.profile.id, c.req.param("itemId"), body),
      201,
    );
  })
  .put("/inventory/:id/tafel", validateJson(tafelUpdateSchema), (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) {
      return c.json(
        authError("invalid_input", "Ungültiger Inventareintrag."),
        400,
      );
    }
    const { text, design } = c.req.valid("json");
    return c.json(
      updateSpotlightTafel(c.var.db, c.var.profile.id, id, text, design),
    );
  })
  .post("/inventory/:id/equip", (c) => {
    const id = Number(c.req.param("id"));
    if (!Number.isSafeInteger(id) || id < 1) {
      return c.json(
        authError("invalid_input", "Ungültiger Inventareintrag."),
        400,
      );
    }
    return c.json(equipItem(c.var.db, c.var.profile.id, id));
  })
  .post("/profiles/:slug/transfer", validateJson(transferSchema), (c) =>
    c.json(
      transferCoins(
        c.var.db,
        c.var.profile,
        c.req.param("slug"),
        c.req.valid("json").amount,
      ),
    ),
  )
  .post("/profiles/:slug/adjust", validateJson(adjustmentSchema), (c) => {
    if (!c.var.profile.isAdmin) {
      return c.json(
        authError("admin_required", "Zugriff nur für die Verwaltung."),
        403,
      );
    }
    const { amount, memo } = c.req.valid("json");
    return c.json(
      adjustCoins(c.var.db, c.var.profile, c.req.param("slug"), amount, memo),
    );
  })
  .post("/visibility", validateJson(visibilitySchema), (c) =>
    c.json(
      reportVisibility(c.var.db, c.var.profile.id, c.req.valid("json").visible),
    ),
  )
  .put("/login-effect", validateJson(activeLoginEffectSchema), (c) =>
    c.json(
      setActiveLoginEffect(
        c.var.db,
        c.var.profile.id,
        c.req.valid("json").effectId,
      ),
    ),
  )
  .put("/login-effect/enabled", validateJson(loginEffectEnabledSchema), (c) =>
    c.json(
      setLoginEffectEnabled(
        c.var.db,
        c.var.profile.id,
        c.req.valid("json").enabled,
      ),
    ),
  )
  .post("/login-effect/claim", (c) => {
    const claim = claimLoginEffect(c.var.db, c.var.profile.id, c.var.sessionId);
    return c.json({
      effectId: claim?.effectId ?? null,
      mode: claim?.mode ?? null,
    });
  })
  .post("/confetti", (c) =>
    c.json({
      confetti:
        claimLoginEffect(c.var.db, c.var.profile.id, c.var.sessionId, true)
          ?.effectId === "confetti",
    }),
  );
