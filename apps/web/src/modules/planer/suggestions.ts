import { gameData } from "@ibso/shared/gamedata";
import {
  calculatePlan,
  compareUnlock,
  type PlanRequest,
  type PlanResult,
  planTotals,
  progressCatalog,
} from "@ibso/shared/planer";
import {
  formatNumber,
  itemName,
  rateLabel,
  recipeName,
  schematicName,
} from "./catalog";

function improvement(before: PlanResult, after: PlanResult) {
  const deliveries = Object.entries(after.delivered);
  if (
    Object.entries(before.delivered).some(
      ([id, rate]) => (after.delivered[id] ?? 0) < rate - 1e-6,
    )
  )
    return;
  const more = deliveries.flatMap(([id, rate]) => {
    const delta = rate - (before.delivered[id] ?? 0);
    return delta > 1e-6 ? [`+${rateLabel(id, delta)} ${itemName(id)}`] : [];
  });
  if (more.length) return more.join(", ");
  if (
    before.status !== "complete" ||
    after.status !== "complete" ||
    !deliveries.length
  )
    return;
  const machines =
    planTotals(before).machineCount - planTotals(after).machineCount;
  const power = before.powerMw.max - after.powerMw.max;
  if (machines > 0) return `${formatNumber(machines)} Maschinen weniger`;
  if (power > 1e-6) return `${formatNumber(power)} MW weniger Spitzenlast`;
  if (before.bottlenecks.length > after.bottlenecks.length)
    return "Weniger Transportengpässe";
}

const configurableSchematics = [...progressCatalog.hub, ...progressCatalog.mam];

export function findSuggestions(request: PlanRequest, result: PlanResult) {
  const suggestions: { label: string; detail: string }[] = [];
  const relevantItems = new Set([
    ...(request.mode === "targets"
      ? Object.keys(request.targets)
      : [request.itemId]),
    ...result.stages.flatMap((stage) => Object.keys(stage.outputs)),
    ...result.missingUnlocks.flatMap((unlock) =>
      unlock.itemId ? [unlock.itemId] : [],
    ),
  ]);
  const availableRecipes = new Set(request.progress.recipeIds);
  const availableBuildings = new Set(request.progress.buildingIds);
  const missingRecipes = new Set(
    result.missingUnlocks.flatMap((unlock) =>
      unlock.kind === "recipe" ? [unlock.recipeId] : [],
    ),
  );
  const missingBuildings = new Set(
    result.missingUnlocks.flatMap((unlock) =>
      unlock.kind === "building" ? [unlock.buildingId] : [],
    ),
  );
  const possibleTiers = new Map<
    string,
    { kind: "belt" | "pipe"; tier: number }
  >();
  for (const [id, link] of Object.entries(gameData.logistics)) {
    if (link.kind === "lift" || availableBuildings.has(id)) continue;
    if (
      result.bottlenecks.some(
        (issue) => issue.kind === link.kind && link.tier > issue.tier,
      )
    ) {
      possibleTiers.set(id, { kind: link.kind, tier: link.tier });
    }
  }

  for (const id of configurableSchematics) {
    const schematic = gameData.schematics[id];
    const transport = schematic.buildings
      .flatMap((buildingId) => possibleTiers.get(buildingId) ?? [])
      .sort((a, b) => b.tier - a.tier)[0];
    if (
      !transport &&
      !schematic.buildings.some((buildingId) =>
        missingBuildings.has(buildingId),
      ) &&
      !schematic.recipes.some((recipeId) => missingRecipes.has(recipeId))
    )
      continue;
    const candidate = transport
      ? {
          ...request,
          modifiers: {
            ...request.modifiers,
            [transport.kind === "belt" ? "beltTier" : "pipeTier"]:
              transport.tier,
          },
        }
      : request;
    const { after } = compareUnlock(candidate, { schematicId: id });
    const detail = improvement(result, after);
    if (detail) suggestions.push({ label: schematicName(id), detail });
    if (suggestions.length >= 3) return suggestions;
  }

  for (const id of progressCatalog.alternate) {
    if (availableRecipes.has(id)) continue;
    const recipe = gameData.recipes[id];
    if (!recipe.machines.some((machineId) => availableBuildings.has(machineId)))
      continue;
    const output = recipe.outputs.find(({ id: itemId }) =>
      relevantItems.has(itemId),
    );
    if (!output) continue;
    const after = calculatePlan({
      ...request,
      progress: { ...request.progress, recipeIds: [...availableRecipes, id] },
      recipeChoices: { ...request.recipeChoices, [output.id]: id },
    });
    const detail = improvement(result, after);
    if (detail) suggestions.push({ label: recipeName(id), detail });
    if (suggestions.length >= 3) break;
  }
  return suggestions;
}
