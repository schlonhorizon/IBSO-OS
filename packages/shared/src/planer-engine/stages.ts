import { type GameMachine, gameData } from "../gamedata/index.ts";
import { precision } from "./linear.ts";
import type {
  MachineRun,
  MissingUnlock,
  PlanModifiers,
  PowerRange,
  ProductionStage,
  Rates,
  StageIdentity,
  TransportBottleneck,
} from "./types.ts";

export interface StageDefinition {
  identity: StageIdentity;
  machineId: string;
  inputs: Rates;
  /** Rates at 100 % clock, including amplification. */
  outputs: Rates;
  primaryItemId: string;
  minClock: number;
  maxClock: number;
  somersloops: number;
  powerMw: PowerRange;
  limit?: number;
  fixedActivity?: number;
  bottlenecks: TransportBottleneck[];
}

interface Link {
  tier: number;
  ratePerMinute: number;
}

export type Transport = Partial<Record<"belt" | "pipe", Link>>;

export function getTransport(
  modifiers: PlanModifiers,
  buildings: ReadonlySet<string>,
): { links: Transport; missing: MissingUnlock[] } {
  const links: Transport = {};
  const missing: MissingUnlock[] = [];
  for (const kind of ["belt", "pipe"] as const) {
    const tier = kind === "belt" ? modifiers.beltTier : modifiers.pipeTier;
    if (tier === undefined) continue;

    const options = Object.entries(gameData.logistics).filter(
      ([, link]) => link.kind === kind,
    );
    const requested = options.find(([, link]) => link.tier === tier);
    if (!requested)
      throw new RangeError(`Unbekannte Transportstufe für ${kind}: ${tier}.`);
    const available = options
      .filter(([id, link]) => link.tier <= tier && buildings.has(id))
      .sort(([, a], [, b]) => b.tier - a.tier)[0]?.[1];
    if (!available || available.tier < tier) {
      missing.push({ kind: "building", buildingId: requested[0] });
    }
    links[kind] = available ?? { tier, ratePerMinute: 0 };
  }
  return { links, missing };
}

export function scaleRates(rates: Rates, scale: number): Rates {
  return Object.fromEntries(
    Object.entries(rates).map(([id, rate]) => [id, rate * scale]),
  );
}

export function recipeRates(
  amounts: readonly { id: string; amount: number }[],
  seconds: number,
) {
  const rates: Record<string, number> = {};
  for (const { id, amount } of amounts) {
    rates[id] = (rates[id] ?? 0) + (amount * 60) / seconds;
  }
  return rates;
}

const { clockBonusPerPowerShard, clockPowerExponent, somersloopPowerExponent } =
  gameData.modifiers;

function slotCount(
  count: number,
  slots: number,
  name: string,
  stageId: string,
): number {
  if (!Number.isInteger(count) || count < 0 || count > slots) {
    throw new RangeError(`Ungültige Anzahl ${name} für ${stageId}: ${count}.`);
  }
  return count;
}

export function configureStage(
  definition: Pick<
    StageDefinition,
    "identity" | "machineId" | "inputs" | "outputs" | "primaryItemId"
  >,
  machine: GameMachine,
  basePowerMw: PowerRange,
  modifiers: PlanModifiers,
  links: Transport,
  count?: number,
  outputRatePerLink?: Rates,
): StageDefinition {
  const { identity, machineId, inputs } = definition;
  const stageId =
    identity.kind === "recipe" ? identity.recipeId : identity.itemId;
  const settings = {
    ...modifiers.machines?.[machineId],
    ...modifiers.stages?.[stageId],
  };
  const shards = slotCount(
    settings.powerShards ?? machine.powerShardSlots,
    machine.powerShardSlots,
    "Power-Shards",
    stageId,
  );
  const somersloops = slotCount(
    settings.somersloops ?? 0,
    machine.somersloopSlots,
    "Somersloops",
    stageId,
  );
  const shardClock = Math.min(
    machine.maxClock,
    1 + shards * clockBonusPerPowerShard,
  );
  const clock =
    settings.clock ?? (settings.powerShards === undefined ? 1 : shardClock);
  if (
    !Number.isFinite(clock) ||
    clock < machine.minClock ||
    clock > machine.maxClock
  ) {
    throw new RangeError(`Ungültiger Takt für ${stageId}: ${clock}.`);
  }
  const initialClock = Math.min(clock, shardClock);
  const amplification = 1 + somersloops * machine.outputBonusPerSomersloop;
  const outputs = scaleRates(definition.outputs, amplification);
  let maxClock = initialClock;
  const bottlenecks: TransportBottleneck[] = [];

  for (const [direction, rates] of [
    ["input", inputs],
    ["output", outputRatePerLink ?? outputs],
  ] as const) {
    for (const [itemId, rate] of Object.entries(rates)) {
      const kind = gameData.items[itemId].form === "solid" ? "belt" : "pipe";
      const link = links[kind];
      if (!link || rate * initialClock <= link.ratePerMinute + precision)
        continue;
      maxClock = Math.min(maxClock, link.ratePerMinute / rate);
      bottlenecks.push({
        stageId,
        itemId,
        direction,
        kind,
        tier: link.tier,
        requiredPerMinute: rate * initialClock,
        capacityPerMinute: link.ratePerMinute,
      });
    }
  }
  // An individual connection must also carry the flow during an active cycle.
  if (maxClock < machine.minClock - precision) maxClock = 0;
  const powerFactor = amplification ** somersloopPowerExponent;
  const powerMw = {
    min: basePowerMw.min * powerFactor,
    max: basePowerMw.max * powerFactor,
  };
  return {
    ...definition,
    outputs,
    minClock: machine.minClock,
    maxClock,
    somersloops,
    powerMw,
    limit:
      maxClock === 0 ? 0 : count === undefined ? undefined : count * maxClock,
    bottlenecks,
  };
}

export function materializeStage(
  stage: StageDefinition,
  activity: number,
): ProductionStage | undefined {
  if (activity <= 0 || stage.maxClock === 0) return undefined;
  const runs: MachineRun[] = [];
  const powerMw = { min: 0, max: 0 };
  function addRun(count: number, targetClock: number) {
    const clock = Math.max(stage.minClock, targetClock);
    const utilization = targetClock / clock;
    const powerShardsEach = Math.max(
      0,
      Math.ceil((clock - 1) / clockBonusPerPowerShard - precision),
    );
    runs.push({
      count,
      clock,
      utilization,
      powerShardsEach,
      somersloopsEach: stage.somersloops,
    });
    const powerFactor = count * utilization * clock ** clockPowerExponent;
    powerMw.min += stage.powerMw.min * powerFactor;
    powerMw.max += stage.powerMw.max * powerFactor;
  }

  const full = Math.floor(activity / stage.maxClock + precision);
  const remainingClock = activity - full * stage.maxClock;
  if (full > 0) addRun(full, stage.maxClock);
  if (full === 0 || remainingClock > precision) addRun(1, remainingClock);
  return {
    ...stage.identity,
    machineId: stage.machineId,
    machineCount: runs.reduce((count, run) => count + run.count, 0),
    runs,
    inputs: scaleRates(stage.inputs, activity),
    outputs: scaleRates(stage.outputs, activity),
    powerMw,
  };
}
