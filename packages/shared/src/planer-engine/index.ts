import { gameData } from "../gamedata/index.ts";
import { collectStages, extractedItems, isAutomated } from "./catalog.ts";
import { maximize, precision, type UpperBound } from "./linear.ts";
import { materializeStage, type StageDefinition } from "./stages.ts";
import type {
  PlanComparison,
  PlanRequest,
  PlanResult,
  PlanUnlock,
  Progress,
  Rates,
} from "./types.ts";

export type * from "./types.ts";

function checkedRates(rates: Rates): [string, number][] {
  return Object.keys(rates)
    .sort()
    .flatMap((id) => {
      const rate = rates[id];
      if (!Object.hasOwn(gameData.items, id))
        throw new RangeError(`Unbekannter Gegenstand: ${id}.`);
      if (!Number.isFinite(rate) || rate < 0)
        throw new RangeError(`Ungültige Rate für ${id}: ${rate}.`);
      return rate > precision ? [[id, rate]] : [];
    });
}

function addRate(rates: Map<string, number>, id: string, rate: number) {
  rates.set(id, (rates.get(id) ?? 0) + rate);
}

function positiveRates(rates: Iterable<[string, number]>): Rates {
  return Object.fromEntries([...rates].filter(([, rate]) => rate > precision));
}

function findMissingInputs(
  stages: readonly StageDefinition[],
  balances: readonly UpperBound[],
  items: readonly string[],
  supplies: Rates,
  targetColumn: number,
  targetId: string,
): string[] {
  const primaryOutputs = new Set(stages.map((stage) => stage.primaryItemId));
  const ingredients = new Set(
    stages.flatMap((stage) => Object.keys(stage.inputs)),
  );
  const candidates = [...ingredients]
    .sort()
    .filter(
      (id) =>
        id !== targetId &&
        (supplies[id] ?? 0) <= precision &&
        (extractedItems.has(id) || !primaryOutputs.has(id)),
    );
  if (candidates.length === 0) return [];

  // Allow absent inputs in a diagnostic solve for one unit of output. Reusing the
  // material balances credits coproducts before reporting which inputs are needed.
  const bounds = balances.map(({ coefficients, limit }, index) => ({
    coefficients: [
      ...coefficients,
      ...candidates.map((id) => (items[index] === id ? -1 : 0)),
    ],
    limit,
  }));
  const delivery = Array.from(
    { length: targetColumn + 1 + candidates.length },
    (_, column) => Number(column === targetColumn),
  );
  bounds.push({ coefficients: delivery, limit: 1 });
  const { values } = maximize(bounds, [
    delivery,
    delivery.map((_, column) => (column > targetColumn ? -1 : 0)),
  ]);
  if (values[targetColumn] <= precision) return [];
  return candidates.filter(
    (_, index) => values[targetColumn + 1 + index] > precision,
  );
}

function missingMaterials(
  stages: readonly StageDefinition[],
  bounds: readonly UpperBound[],
  items: readonly string[],
  targets: readonly [string, number][],
  firstTarget: number,
  objectives: readonly number[][],
  inputMode: boolean,
): Rates {
  const outputs = new Set(
    stages.flatMap((stage) => Object.keys(stage.outputs)),
  );
  const ingredients = new Set(
    stages.flatMap((stage) => Object.keys(stage.inputs)),
  );
  const candidates = items.filter(
    (id) => extractedItems.has(id) || (ingredients.has(id) && !outputs.has(id)),
  );
  if (!candidates.length) return {};

  // Keep the real balances and capacities. Additional supply variables show
  // how much would be needed to make the requested deliveries feasible.
  const variableCount = firstTarget + targets.length;
  const diagnostic = bounds.map(({ coefficients, limit }, index) => ({
    coefficients: [
      ...coefficients,
      ...candidates.map((id) => (items[index] === id ? -1 : 0)),
    ],
    limit,
  }));
  const [delivery, ...costs] = objectives.map((objective) => [
    ...objective,
    ...candidates.map(() => 0),
  ]);
  if (inputMode) diagnostic.push({ coefficients: delivery, limit: 1 });
  const { values } = maximize(diagnostic, [
    delivery,
    delivery.map((_, index) => (index >= variableCount ? -1 : 0)),
    ...costs,
  ]);
  return positiveRates(
    candidates.map((id, index) => [id, values[variableCount + index]]),
  );
}

function maximumOutput(
  bounds: readonly UpperBound[],
  firstTarget: number,
  targets: readonly [string, number][],
): Rates | undefined {
  // Replace the individual target variables with a single multiplier so a
  // multi-product plan keeps its requested ratios beyond the requested rates.
  const { values, unbounded } = maximize(
    bounds.map(({ coefficients, limit }) => ({
      coefficients: [
        ...coefficients.slice(0, firstTarget),
        coefficients.slice(firstTarget).reduce((sum, value) => sum + value, 0),
      ],
      limit,
    })),
    [
      Array.from({ length: firstTarget + 1 }, (_, index) =>
        Number(index === firstTarget),
      ),
    ],
  );
  return unbounded
    ? undefined
    : Object.fromEntries(
        targets.map(([id, rate]) => [id, rate * values[firstTarget]]),
      );
}

/**
 * Balances steady-state flows. Target mode maximizes the sum of fulfilled target
 * fractions. Input mode maximizes delivery of one item from the given supplies.
 * Target plans and explicit-source plans prefer existing inputs over making
 * or extracting the same items.
 * An unbounded result has no finite maximum. Its flows describe a feasible plan.
 */
export function calculatePlan(request: PlanRequest): PlanResult {
  const explicitSources = request.sources !== undefined;
  const targets =
    request.mode === "targets"
      ? checkedRates(request.targets)
      : checkedRates({ [request.itemId]: 1 });
  const supplies = checkedRates(
    request.mode === "targets" ? (request.supplies ?? {}) : request.inputs,
  );
  const { stages, missing, explicitMissing } = collectStages(
    request,
    Object.fromEntries(targets),
  );

  // Variables are machine-equivalents at 100 %, amounts consumed from supplies,
  // and delivered target fractions (or delivered units in input mode).
  const flows: { inputs: Rates; outputs: Rates }[] = [
    ...stages.map(({ inputs, outputs }) => ({ inputs, outputs })),
    ...supplies.map(([id]) => ({ inputs: {}, outputs: { [id]: 1 } })),
    ...targets.map(([id, rate]) => ({ inputs: { [id]: rate }, outputs: {} })),
  ];
  const items = [
    ...new Set(
      flows.flatMap(({ inputs, outputs }) => [
        ...Object.keys(inputs),
        ...Object.keys(outputs),
      ]),
    ),
  ];
  const bounds: UpperBound[] = items.map((id) => ({
    coefficients: flows.map(
      ({ inputs, outputs }) => (inputs[id] ?? 0) - (outputs[id] ?? 0),
    ),
    limit: 0,
  }));
  function cap(index: number, limit: number | undefined) {
    if (limit === undefined) return;
    bounds.push({
      coefficients: flows.map((_, column) => Number(column === index)),
      limit,
    });
  }
  const firstSupply = stages.length;
  const firstTarget = firstSupply + supplies.length;
  for (const [index, stage] of stages.entries()) cap(index, stage.limit);
  for (const [index, [, limit]] of supplies.entries())
    cap(firstSupply + index, limit);
  const maxOutput =
    explicitSources && request.mode === "targets" && targets.length > 0
      ? maximumOutput(bounds, firstTarget, targets)
      : undefined;
  if (request.mode === "targets") {
    for (const [index] of targets.entries()) cap(firstTarget + index, 1);
  }

  function extractionCost(index: number) {
    const stage = stages[index];
    return stage?.identity.kind === "extraction"
      ? -stage.outputs[stage.identity.itemId]
      : 0;
  }
  const suppliedItems = new Set(supplies.map(([id]) => id));
  const objectives = [
    flows.map((_, index) => Number(index >= firstTarget)),
    ...((explicitSources || request.mode === "targets") && supplies.length
      ? [
          flows.map((_, index) => {
            const stage = stages[index];
            return stage
              ? Object.entries(stage.outputs).reduce(
                  (cost, [id, rate]) =>
                    cost - (suppliedItems.has(id) ? rate : 0),
                  0,
                )
              : 0;
          }),
        ]
      : []),
    flows.map((_, index) =>
      index >= firstSupply && index < firstTarget ? -1 : extractionCost(index),
    ),
    flows.map((_, index) => extractionCost(index)),
    flows.map((_, index) => (index < firstSupply ? -1 : 0)),
  ];
  const { values, unbounded } = maximize(bounds, objectives);
  const delivered = targets.map(([id, rate], index): [string, number] => [
    id,
    values[firstTarget + index] * rate,
  ]);
  const shortfall =
    request.mode === "targets"
      ? positiveRates(
          targets.map(([id, rate], index) => [id, rate - delivered[index][1]]),
        )
      : {};
  const partial =
    Object.keys(shortfall).length > 0 ||
    (request.mode === "inputs" && delivered[0][1] <= precision);

  const result: PlanResult = {
    status: unbounded ? "unbounded" : partial ? "partial" : "complete",
    stages: [],
    delivered: Object.fromEntries(delivered),
    rawMaterials: {},
    byproducts: {},
    surplus: {},
    shortfall,
    unusedInputs: {},
    inputAllocations: [],
    missingMaterials:
      explicitSources && partial && !unbounded
        ? missingMaterials(
            stages,
            bounds,
            items,
            targets,
            firstTarget,
            objectives,
            request.mode === "inputs",
          )
        : {},
    ...(maxOutput && { maximumOutput: maxOutput }),
    missingInputs:
      !explicitSources && request.mode === "inputs" && partial && !unbounded
        ? findMissingInputs(
            stages,
            bounds,
            items,
            request.inputs,
            firstTarget,
            request.itemId,
          )
        : [],
    powerMw: { min: 0, max: 0 },
    powerShards: 0,
    somersloops: 0,
    bottlenecks: [],
    missingUnlocks: [
      ...explicitMissing,
      ...(partial && !unbounded ? missing : []),
    ],
  };
  const raw = new Map<string, number>();
  const byproducts = new Map<string, number>();
  const net = new Map<string, number>();

  for (const [index, stage] of stages.entries()) {
    const activity = stage.fixedActivity ?? values[index];
    if (
      stage.fixedActivity !== undefined ||
      (stage.maxClock === 0 && partial) ||
      (activity > precision && activity >= stage.maxClock - precision)
    ) {
      result.bottlenecks.push(...stage.bottlenecks);
    }
    const run = materializeStage(stage, activity);
    if (!run) continue;
    result.stages.push(run);
    for (const [id, rate] of Object.entries(run.inputs))
      addRate(net, id, -rate);
    for (const [id, rate] of Object.entries(run.outputs)) {
      addRate(net, id, rate);
      if (run.kind === "extraction") addRate(raw, id, rate);
      if (id !== stage.primaryItemId) addRate(byproducts, id, rate);
    }
    result.powerMw.min += run.powerMw.min;
    result.powerMw.max += run.powerMw.max;
    for (const machine of run.runs) {
      result.powerShards += machine.count * machine.powerShardsEach;
      result.somersloops += machine.count * machine.somersloopsEach;
    }
  }

  const unused = new Map<string, number>();
  for (const [index, [id, available]] of supplies.entries()) {
    const allocated = explicitSources ? available : values[firstSupply + index];
    let remaining = allocated;
    for (const stage of result.stages) {
      if (stage.kind !== "recipe") continue;
      const perMinute = Math.min(remaining, stage.inputs[id] ?? 0);
      if (perMinute <= precision) continue;
      result.inputAllocations.push({
        itemId: id,
        perMinute,
        recipeId: stage.recipeId,
      });
      remaining -= perMinute;
    }
    const direct = Math.min(remaining, result.delivered[id] ?? 0);
    if (direct > precision) {
      result.inputAllocations.push({ itemId: id, perMinute: direct });
      remaining -= direct;
    }
    const used = explicitSources ? available - remaining : allocated;
    addRate(unused, id, available - used);
    if (!explicitSources || extractedItems.has(id)) addRate(raw, id, used);
    addRate(net, id, explicitSources ? available : used);
  }
  for (const [id, rate] of delivered) addRate(net, id, -rate);
  result.rawMaterials = positiveRates(raw);
  result.byproducts = positiveRates(byproducts);
  result.surplus = positiveRates(net);
  result.unusedInputs = positiveRates(unused);
  return result;
}

function withUnlock(progress: Progress, unlock: PlanUnlock): Progress {
  const recipes = new Set(progress.recipeIds);
  const buildings = new Set(progress.buildingIds);
  if ("recipeId" in unlock) {
    if (!Object.hasOwn(gameData.recipes, unlock.recipeId)) {
      throw new RangeError(`Unbekanntes Rezept: ${unlock.recipeId}.`);
    }
    recipes.add(unlock.recipeId);
  } else {
    if (!Object.hasOwn(gameData.schematics, unlock.schematicId)) {
      throw new RangeError(`Unbekannter Bauplan: ${unlock.schematicId}.`);
    }
    const granted = new Set([unlock.schematicId]);
    for (const id of granted) {
      const schematic = gameData.schematics[id];
      if (!schematic) continue;
      for (const recipeId of schematic.recipes) recipes.add(recipeId);
      for (const buildingId of schematic.buildings) buildings.add(buildingId);
      for (const schematicId of schematic.schematics) granted.add(schematicId);
    }
  }
  return { recipeIds: [...recipes], buildingIds: [...buildings] };
}

function unlockedTiers(progress: Progress, minerTierLimit = Infinity) {
  const tiers = { minerTier: 0, beltTier: 0, pipeTier: 0 };
  for (const id of progress.buildingIds) {
    const extractor = gameData.extraction[id];
    if (
      extractor?.kind === "miner" &&
      extractor.tier !== undefined &&
      extractor.tier <= minerTierLimit
    )
      tiers.minerTier = Math.max(tiers.minerTier, extractor.tier);
    const link = gameData.logistics[id];
    if (link?.kind === "belt")
      tiers.beltTier = Math.max(tiers.beltTier, link.tier);
    if (link?.kind === "pipe")
      tiers.pipeTier = Math.max(tiers.pipeTier, link.tier);
  }
  return tiers;
}

function rateDelta(before: Rates, after: Rates): Rates {
  const ids = [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ].sort();
  return Object.fromEntries(
    ids.flatMap((id) => {
      const difference = (after[id] ?? 0) - (before[id] ?? 0);
      return Math.abs(difference) > precision ? [[id, difference]] : [];
    }),
  );
}

export function compareUnlock(
  request: PlanRequest,
  unlock: PlanUnlock,
): PlanComparison {
  const progress = withUnlock(request.progress, unlock);
  const knownRecipes = new Set(request.progress.recipeIds);
  const availableBuildings = new Set(progress.buildingIds);
  const recipeChoices = { ...request.recipeChoices };
  // By sorted ID, the first usable new recipe for each unconfigured item wins.
  for (const id of [...progress.recipeIds].sort()) {
    if (knownRecipes.has(id)) continue;
    const recipe = gameData.recipes[id];
    if (
      !recipe ||
      !isAutomated(recipe) ||
      !recipe.machines.some((machine) => availableBuildings.has(machine))
    )
      continue;
    const item = recipe.outputs[0];
    if (item && !Object.hasOwn(recipeChoices, item.id))
      recipeChoices[item.id] = id;
  }

  const beforeModifiers = { ...request.modifiers };
  const afterModifiers = { ...request.modifiers };
  const beforeTiers = unlockedTiers(
    request.progress,
    request.modifiers?.minerTier,
  );
  const afterTiers = unlockedTiers(progress, request.modifiers?.minerTier);
  for (const key of ["minerTier", "beltTier", "pipeTier"] as const) {
    if (
      afterTiers[key] <= beforeTiers[key] ||
      (key !== "minerTier" && request.modifiers?.[key] !== undefined)
    )
      continue;
    // Compare the actual unlocked connection on both sides. If the first tier
    // is unlocked, the baseline asks for it and reports it as unavailable.
    beforeModifiers[key] =
      beforeTiers[key] || request.modifiers?.[key] || afterTiers[key];
    afterModifiers[key] = afterTiers[key];
  }
  const before = calculatePlan({ ...request, modifiers: beforeModifiers });
  const after = calculatePlan({
    ...request,
    progress,
    recipeChoices,
    modifiers: afterModifiers,
  });
  const machines = (plan: PlanResult) =>
    plan.stages.reduce((total, stage) => total + stage.machineCount, 0);
  return {
    before,
    after,
    delta: {
      status: { before: before.status, after: after.status },
      delivered: rateDelta(before.delivered, after.delivered),
      rawMaterials: rateDelta(before.rawMaterials, after.rawMaterials),
      powerMw: {
        min: after.powerMw.min - before.powerMw.min,
        max: after.powerMw.max - before.powerMw.max,
      },
      machineCount: machines(after) - machines(before),
    },
  };
}
