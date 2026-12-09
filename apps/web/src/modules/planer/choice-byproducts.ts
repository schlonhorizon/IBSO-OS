import { gameData } from "@ibso/shared/gamedata";
import type { PlanRequest, PlanResult } from "@ibso/shared/planer";

/**
 * Byproducts of forced recipes that the plan does not reuse: they appear in
 * the surplus. Uses only data the result already carries.
 */
export function unusedChoiceByproducts(
  request: Pick<PlanRequest, "recipeChoices">,
  result: Pick<PlanResult, "stages" | "surplus">,
) {
  const chosen = new Set(Object.values(request.recipeChoices ?? {}));
  const unused = new Map<string, number>();
  for (const stage of result.stages) {
    if (stage.kind !== "recipe" || !chosen.has(stage.recipeId)) continue;
    for (const { id } of gameData.recipes[stage.recipeId].outputs.slice(1)) {
      const rate = result.surplus[id];
      if (rate > 0) unused.set(id, rate);
    }
  }
  return unused;
}
