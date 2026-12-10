import { zValidator } from "@hono/zod-validator";
import { gameData } from "@ibso/shared/gamedata";
import {
  calculatePlan,
  createPlanSchema,
  type PlanInput,
  type Progress,
  planIdSchema,
  planTotals,
  progressChangeSchema,
  resolveProgress,
  toPlanRequest,
  updatePlanSchema,
} from "@ibso/shared/planer";
import { saveIdSchema, saveSnapshotSchema } from "@ibso/shared/savegame";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type { AppEnv } from "../../core/app.ts";
import { authError } from "../../core/auth/session.ts";
import { gameProgress, plans } from "./schema.ts";
import {
  listPlans,
  readPlan,
  readProgress,
  reconcileSave,
  selectSave,
  setProgress,
} from "./service.ts";

function validateJson<T extends Parameters<typeof zValidator>[1]>(schema: T) {
  return zValidator("json", schema, (result, c) => {
    if (!result.success) {
      return c.json(
        authError("invalid_input", "Bitte prüfe deine Eingaben."),
        400,
      );
    }
  });
}

const validatePlanId = zValidator("param", planIdSchema, (result, c) => {
  if (!result.success) {
    return c.json(authError("invalid_input", "Ungültige Plannummer."), 400);
  }
});
const validateSaveId = zValidator("param", saveIdSchema, (result, c) => {
  if (!result.success) {
    return c.json(
      authError("invalid_input", "Ungültige Spielstandnummer."),
      400,
    );
  }
});
const planNotFound = authError("plan_not_found", "Plan nicht gefunden.");

const sameProgress = (a: Progress, b: Progress) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Prüft Fortschritt, gesperrte Rezepte und Modifier eines Plans und
 * berechnet die Summen. Bei einem Fehler steht der Grund bereit.
 */
function checkPlan(
  input: PlanInput,
  progress: Progress,
  expectedProgress: Progress | undefined,
) {
  const fail = (code: string, message: string, status: 400 | 409) => ({
    failure: { body: authError(code, message), status },
  });
  if (expectedProgress && !sameProgress(expectedProgress, progress)) {
    return fail(
      "progress_changed",
      "Der Gruppenfortschritt hat sich geändert. Prüfe die aktualisierte Berechnung und speichere erneut.",
      409,
    );
  }
  if (
    Object.values(input.recipeChoices).some(
      (id) =>
        !progress.recipeIds.includes(id) ||
        !gameData.recipes[id].machines.some((machine) =>
          progress.buildingIds.includes(machine),
        ),
    )
  ) {
    return fail(
      "recipe_locked",
      "Mindestens ein gewähltes Rezept oder seine Maschine ist gesperrt.",
      400,
    );
  }
  try {
    return {
      totals: planTotals(calculatePlan(toPlanRequest(input, progress))),
    };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return fail(
      "invalid_plan",
      "Die gewählten Modifier passen nicht zu den Produktionsanlagen.",
      400,
    );
  }
}

export const router = new Hono<AppEnv>()
  .get("/progress", (c) => {
    return c.json(readProgress(c.var.db));
  })
  .put("/progress", validateJson(progressChangeSchema), async (c) => {
    const { db, profile, emit } = c.var;
    const change = c.req.valid("json");
    const entry = setProgress(db, change, profile.id, "manuell");
    await emit("planer.progress_updated", {
      actorId: profile.id,
      subjectType: "game_progress",
      subjectId: entry.id,
      data: { ...change, source: entry.source },
    });
    return c.json({ entry }, 200);
  })
  .post("/progress/reconcile", async (c) => {
    const { db, profile, emit } = c.var;
    const id = db.transaction(() => reconcileSave(db, profile.id), {
      behavior: "immediate",
    });
    if (id === undefined) {
      return c.json(
        authError(
          "save_not_found",
          "Es wurde noch kein Spielstand übernommen.",
        ),
        404,
      );
    }
    await emit("planer.progress_updated", {
      actorId: profile.id,
      subjectType: "planer_save_state",
      subjectId: 1,
      data: { source: "spielstand", archiveId: id },
    });
    return c.json(readProgress(db), 200);
  })
  .put(
    "/progress/save/:id",
    validateSaveId,
    validateJson(saveSnapshotSchema),
    async (c) => {
      const { db, profile, emit } = c.var;
      const { id: archiveId } = c.req.valid("param");
      const snapshot = c.req.valid("json");
      db.transaction(
        () => selectSave(db, { archiveId, selectedBy: profile.id, snapshot }),
        { behavior: "immediate" },
      );
      await emit("planer.progress_updated", {
        actorId: profile.id,
        subjectType: "planer_save_state",
        subjectId: 1,
        data: { source: "spielstand", archiveId },
      });
      return c.json(readProgress(db), 200);
    },
  )
  .get("/plans", (c) => {
    const { db, profile } = c.var;
    return c.json({
      plans: listPlans(db).map((plan) => ({
        ...plan,
        canDelete: profile.isAdmin || plan.createdBy === profile.id,
      })),
    });
  })
  .post("/plans", validateJson(createPlanSchema), async (c) => {
    const { db, profile, emit } = c.var;
    const { name, input, sourcePlanId, expectedProgress } = c.req.valid("json");
    const source =
      sourcePlanId === undefined ? undefined : readPlan(db, sourcePlanId);
    if (sourcePlanId !== undefined && !source) return c.json(planNotFound, 404);

    const progress =
      source?.progress ?? resolveProgress(db.select().from(gameProgress).all());
    const checked = checkPlan(input, progress, expectedProgress);
    if ("failure" in checked) {
      return c.json(checked.failure.body, checked.failure.status);
    }
    const { totals } = checked;
    const plan = db
      .insert(plans)
      .values({
        name,
        createdBy: profile.id,
        input,
        progress,
        totals,
      })
      .returning()
      .get();
    await emit("planer.plan_created", {
      actorId: profile.id,
      subjectType: "plan",
      subjectId: plan.id,
      data: { name, sourcePlanId },
    });
    return c.json({ plan: { ...plan, input, creatorName: profile.name } }, 201);
  })
  .get("/plans/:id", validatePlanId, (c) => {
    const plan = readPlan(c.var.db, c.req.valid("param").id);
    return plan ? c.json({ plan }, 200) : c.json(planNotFound, 404);
  })
  .put(
    "/plans/:id",
    validatePlanId,
    validateJson(updatePlanSchema),
    async (c) => {
      const { db, profile, emit } = c.var;
      const { id } = c.req.valid("param");
      const { name, input, expectedProgress } = c.req.valid("json");
      const plan = readPlan(db, id);
      if (!plan) return c.json(planNotFound, 404);
      if (plan.createdBy !== profile.id && !profile.isAdmin) {
        return c.json(
          authError(
            "plan_update_forbidden",
            "Nur der Ersteller oder die Verwaltung darf diesen Plan ändern.",
          ),
          403,
        );
      }
      // Ohne Angabe bleibt der Stand des Plans. Eine Berechnung mit dem
      // aktuellen Gruppenfortschritt ersetzt ihn, alles andere ist veraltet.
      const live = resolveProgress(db.select().from(gameProgress).all());
      const progress =
        expectedProgress && sameProgress(expectedProgress, live)
          ? live
          : plan.progress;
      const checked = checkPlan(input, progress, expectedProgress);
      if ("failure" in checked) {
        return c.json(checked.failure.body, checked.failure.status);
      }
      const { totals } = checked;
      db.update(plans)
        .set({ name, input, progress, totals })
        .where(eq(plans.id, id))
        .run();
      await emit("planer.plan_updated", {
        actorId: profile.id,
        subjectType: "plan",
        subjectId: id,
        data: { name },
      });
      return c.json({ plan: { ...plan, name, input, progress, totals } }, 200);
    },
  )
  .delete("/plans/:id", validatePlanId, async (c) => {
    const { db, profile, emit } = c.var;
    const { id } = c.req.valid("param");
    const plan = readPlan(db, id);
    if (!plan) return c.json(planNotFound, 404);
    if (plan.createdBy !== profile.id && !profile.isAdmin) {
      return c.json(
        authError(
          "plan_delete_forbidden",
          "Nur der Ersteller oder die Verwaltung darf diesen Plan löschen.",
        ),
        403,
      );
    }
    db.delete(plans).where(eq(plans.id, id)).run();
    await emit("planer.plan_deleted", {
      actorId: profile.id,
      subjectType: "plan",
      subjectId: id,
      data: { name: plan.name },
    });
    return c.json({ id });
  });
