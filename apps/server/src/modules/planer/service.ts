import {
  type ProgressChange,
  type ProgressSource,
  upgradePlanInput,
} from "@ibso/shared/planer";
import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { gameProgress, plans } from "./schema.ts";

export function setProgress(
  db: AppDatabase,
  change: ProgressChange,
  updatedBy: number,
  source: ProgressSource,
) {
  const values = {
    gameId: change.gameId,
    enabled:
      change.category === "phase" ? change.gameId !== null : change.enabled,
    updatedBy,
    updatedAt: new Date().toISOString(),
    source,
  };
  return db
    .insert(gameProgress)
    .values({
      ...values,
      category: change.category,
      entryKey: change.category === "phase" ? "phase" : change.gameId,
    })
    .onConflictDoUpdate({
      target: [gameProgress.category, gameProgress.entryKey],
      set: values,
    })
    .returning()
    .get();
}

const planFields = {
  id: plans.id,
  name: plans.name,
  createdBy: plans.createdBy,
  creatorName: profiles.name,
  createdAt: plans.createdAt,
  totals: plans.totals,
};

export function listPlans(db: AppDatabase) {
  return db
    .select(planFields)
    .from(plans)
    .innerJoin(profiles, eq(plans.createdBy, profiles.id))
    .orderBy(desc(plans.id))
    .all();
}

export function readPlan(db: AppDatabase, id: number) {
  const plan = db
    .select({ ...planFields, input: plans.input, progress: plans.progress })
    .from(plans)
    .innerJoin(profiles, eq(plans.createdBy, profiles.id))
    .where(eq(plans.id, id))
    .get();
  return plan && { ...plan, input: upgradePlanInput(plan.input) };
}
