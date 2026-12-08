import { gameData } from "@ibso/shared/gamedata";
import { collectStages } from "./catalog.ts";
import { maximize, precision, type UpperBound } from "./linear.ts";
import { materializeStage } from "./stages.ts";
import type {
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

/**
 * Balances steady-state flows. Target mode maximizes the sum of fulfilled target
 * fractions. Input mode maximizes delivery of one item from the given supplies.
 * Both then minimize raw material use, extraction and stage activity, in that order.
 * An unbounded result has no finite maximum. Its flows describe a feasible plan.
 */
export function calculatePlan(request: PlanRequest): PlanResult {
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
  const items = new Set(
    flows.flatMap(({ inputs, outputs }) => [
      ...Object.keys(inputs),
      ...Object.keys(outputs),
    ]),
  );
  const bounds: UpperBound[] = [...items].map((id) => ({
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
  if (request.mode === "targets") {
    for (const [index] of targets.entries()) cap(firstTarget + index, 1);
  }

  function extractionCost(index: number) {
    const stage = stages[index];
    return stage?.identity.kind === "extraction"
      ? -stage.outputs[stage.identity.itemId]
      : 0;
  }
  const { values, unbounded } = maximize(bounds, [
    flows.map((_, index) => Number(index >= firstTarget)),
    flows.map((_, index) =>
      index >= firstSupply && index < firstTarget ? -1 : extractionCost(index),
    ),
    flows.map((_, index) => extractionCost(index)),
    flows.map((_, index) => (index < firstSupply ? -1 : 0)),
  ]);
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
    unusedInputs: positiveRates(
      supplies.map(([id, rate], index) => [
        id,
        rate - values[firstSupply + index],
      ]),
    ),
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
    const activity = values[index];
    if (
      (stage.maxClock === 0 && partial) ||
      (activity > precision && activity >= stage.maxClock - precision)
    ) {
      result.bottlenecks.push(...stage.bottlenecks);
    }
    if (activity <= 0) continue;

    const run = materializeStage(stage, activity);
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

  for (const [index, [id]] of supplies.entries()) {
    const used = values[firstSupply + index];
    addRate(raw, id, used);
    addRate(net, id, used);
  }
  for (const [id, rate] of delivered) addRate(net, id, -rate);
  result.rawMaterials = positiveRates(raw);
  result.byproducts = positiveRates(byproducts);
  result.surplus = positiveRates(net);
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

export function compareUnlock(request: PlanRequest, unlock: PlanUnlock) {
  const progress = withUnlock(request.progress, unlock);
  return {
    before: calculatePlan(request),
    after: calculatePlan({ ...request, progress }),
  };
}
