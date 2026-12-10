import {
  type RecipeMode,
  type WerkPlan,
  werkPlanStageSchema,
} from "@ibso/shared";
import type { werke } from "./schema.ts";
import { WerkeError } from "./service.ts";

type WerkRow = typeof werke.$inferSelect;

export function toRecipeMode(value: string): RecipeMode {
  return value === "plan" ? "plan" : "simple";
}

/** Gespeicherte Planung des Werks, `null` ohne Verknüpfung. */
export function readPlan(row: WerkRow): WerkPlan | null {
  if (row.planId === null || row.planTitle === null) return null;
  const stages = werkPlanStageSchema.array().safeParse(row.planSummary);
  return {
    id: row.planId,
    title: row.planTitle,
    stages: stages.success ? stages.data : [],
    syncedAt: row.planSyncedAt ?? row.createdAt,
  };
}

/** Im Modus „Detailplanung“ sind Rezept, Strom und Lieferungen nur lesbar. */
export function assertSimpleMode(row: WerkRow) {
  if (toRecipeMode(row.recipeMode) === "plan") {
    throw new WerkeError(
      409,
      "plan_mode",
      "Dieses Werk nutzt eine Detailplanung. Rezept, Strom und Lieferungen sind dort nur lesbar. Zum Ändern bitte in den Modus „Einfach“ wechseln.",
    );
  }
}
