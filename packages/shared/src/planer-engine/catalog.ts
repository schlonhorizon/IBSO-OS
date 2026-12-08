import {
  type GameExtractor,
  type GameRecipe,
  gameData,
} from "../gamedata/index.ts";
import {
  configureStage,
  getTransport,
  recipeRates,
  type StageDefinition,
  type Transport,
} from "./stages.ts";
import type {
  ExtractionSource,
  MissingUnlock,
  PlanRequest,
  Rates,
  WellSatellites,
} from "./types.ts";

type AutomatedRecipe = GameRecipe & { seconds: number };

export function isAutomated(recipe: GameRecipe): recipe is AutomatedRecipe {
  return (
    recipe.kind === "manufacturing" &&
    recipe.seconds !== null &&
    recipe.machines.length > 0
  );
}

export const extractedItems = new Set(
  Object.values(gameData.extraction).flatMap(({ resources }) => resources),
);

export function isValidExtractionSource(source: ExtractionSource): boolean {
  const { itemId, extractorId, purity, clock, count, satellitesPerWell } =
    source;
  const extractor = Object.hasOwn(gameData.extraction, extractorId)
    ? gameData.extraction[extractorId]
    : undefined;
  if (!extractor?.resources.includes(itemId)) return false;
  const machine = gameData.machines[extractor.clockFrom ?? extractorId];
  return (
    Object.hasOwn(extractor.ratesPerMinute, purity) &&
    Number.isFinite(clock) &&
    clock >= machine.minClock &&
    clock <= machine.maxClock &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    (satellitesPerWell === undefined ||
      (extractor.kind === "wellExtractor" &&
        Number.isSafeInteger(satellitesPerWell) &&
        satellitesPerWell > 0))
  );
}

function fixedExtraction(
  source: ExtractionSource,
  sourceIndex: number,
  buildings: ReadonlySet<string>,
  links: Transport,
  missing: MissingUnlock[],
): StageDefinition | undefined {
  const { itemId, extractorId, purity, clock, count } = source;
  if (!isValidExtractionSource(source)) {
    throw new RangeError(`Ungültige Förderquelle für ${itemId}.`);
  }
  const extractor = gameData.extraction[extractorId];
  const machineId = extractor.clockFrom ?? extractorId;
  const locked = [...new Set([extractorId, machineId])].filter(
    (id) => !buildings.has(id),
  );
  if (locked.length) {
    for (const buildingId of locked)
      missing.push({ kind: "building", itemId, buildingId });
    return undefined;
  }

  const machine = gameData.machines[machineId];
  const rate = extractor.ratesPerMinute[purity] ?? 0;
  const satellites =
    extractor.kind === "wellExtractor"
      ? (source.satellitesPerWell ?? 4)
      : undefined;
  const stage = configureStage(
    {
      identity: {
        kind: "extraction",
        itemId,
        extractorId,
        sourceIndex,
        ...(satellites !== undefined && {
          satellitesPerWell: { [purity]: satellites },
        }),
      },
      machineId,
      inputs: {},
      outputs: { [itemId]: rate * (satellites ?? 1) },
      primaryItemId: itemId,
    },
    machine,
    { min: machine.basePowerMw, max: machine.basePowerMw },
    { stages: { [itemId]: { clock } } },
    links,
    count,
    { [itemId]: rate },
  );
  // Each connection caps its own usable throughput. The configured machines
  // still run at the selected clock, including when there is surplus.
  const capacity = stage.bottlenecks[0]?.capacityPerMinute ?? Infinity;
  const usableRate = Math.min(rate, capacity / clock) * (satellites ?? 1);
  return {
    ...stage,
    outputs: { [itemId]: usableRate },
    maxClock: clock,
    limit: count * clock,
    fixedActivity: count * clock,
    bottlenecks: stage.bottlenecks.map((issue) => ({ ...issue, sourceIndex })),
  };
}

function wellRates(extractor: GameExtractor, satellites: WellSatellites) {
  let total = 0;
  let perLink = 0;
  for (const purity of ["impure", "normal", "pure"] as const) {
    const count = satellites[purity] ?? 0;
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RangeError(`Ungültige Anzahl Fracking-Satelliten: ${count}.`);
    }
    if (count === 0) continue;
    const rate = extractor.ratesPerMinute[purity];
    if (rate === undefined)
      throw new RangeError(`Ungültige Fracking-Reinheit: ${purity}.`);
    total += count * rate;
    perLink = Math.max(perLink, rate);
  }
  if (total === 0)
    throw new RangeError(
      "Ein Fracking-Vorkommen braucht mindestens einen Satelliten.",
    );
  return { total, perLink };
}

const primaryRecipes = new Map<string, string[]>();
const secondaryRecipes = new Map<string, string[]>();
for (const [recipeId, recipe] of Object.entries(gameData.recipes)) {
  if (!isAutomated(recipe)) continue;
  for (const [index, { id }] of recipe.outputs.entries()) {
    const catalog = index === 0 ? primaryRecipes : secondaryRecipes;
    const ids = catalog.get(id) ?? [];
    ids.push(recipeId);
    catalog.set(id, ids);
  }
}

function standardRecipes(itemId: string, ids: readonly string[]): string[] {
  const itemName = gameData.items[itemId].nameEn;
  const rank = (id: string) => Number(gameData.recipes[id].nameEn !== itemName);
  // Unpacking converts supplied packages and is available as an explicit choice.
  return ids
    .filter(
      (id) =>
        !gameData.recipes[id].alternate && !id.startsWith("Recipe_Unpackage"),
    )
    .sort()
    .sort((a, b) => rank(a) - rank(b));
}

export function collectStages(request: PlanRequest, targets: Rates) {
  const modifiers = request.modifiers ?? {};
  const buildings = new Set(request.progress.buildingIds);
  const recipes = new Set(request.progress.recipeIds);
  const { links, missing: explicitMissing } = getTransport(
    modifiers,
    buildings,
  );
  const missing: MissingUnlock[] = [];
  const stages = new Map<string, StageDefinition>();
  const required = new Set(Object.keys(targets).sort());
  for (const [index, source] of (request.sources ?? []).entries()) {
    const stage = fixedExtraction(
      source,
      index,
      buildings,
      links,
      explicitMissing,
    );
    if (stage) stages.set(`source:${index}`, stage);
  }

  function addRecipe(
    itemId: string,
    recipeId: string,
    issues: MissingUnlock[],
  ): boolean {
    const recipe = gameData.recipes[recipeId];
    if (
      !recipe ||
      !isAutomated(recipe) ||
      !recipe.outputs.some(({ id }) => id === itemId)
    ) {
      throw new RangeError(
        `Rezept ${recipeId} kann ${itemId} nicht maschinell herstellen.`,
      );
    }
    if (!recipes.has(recipeId)) {
      issues.push({ kind: "recipe", itemId, recipeId });
      return false;
    }
    const machineId = recipe.machines.find(
      (id) => buildings.has(id) && gameData.machines[id],
    );
    if (!machineId) {
      for (const buildingId of recipe.machines) {
        issues.push({ kind: "building", itemId, recipeId, buildingId });
      }
      return false;
    }
    if (stages.has(recipeId)) return true;

    const machine = gameData.machines[machineId];
    const inputs = recipeRates(recipe.inputs, recipe.seconds);
    const outputs = recipeRates(recipe.outputs, recipe.seconds);
    const basePower = { min: machine.basePowerMw, max: machine.basePowerMw };
    stages.set(
      recipeId,
      configureStage(
        {
          identity: { kind: "recipe", recipeId },
          machineId,
          inputs,
          outputs,
          primaryItemId: recipe.outputs[0].id,
        },
        machine,
        recipe.powerMw ?? machine.powerRangeMw ?? basePower,
        modifiers,
        links,
      ),
    );
    for (const id of Object.keys(inputs).sort()) required.add(id);
    return true;
  }

  function addExtraction(itemId: string): boolean {
    if (request.sources !== undefined) return extractedItems.has(itemId);
    const source = modifiers.sources?.[itemId];
    const options = Object.entries(gameData.extraction).filter(
      ([, extractor]) => extractor.resources.includes(itemId),
    );
    if (options.length === 0 && !source) return false;
    if (request.mode === "inputs") return true;

    const wantsWell = source?.satellitesPerWell !== undefined;
    const wellOption = options.find(
      ([, extractor]) => extractor.kind === "wellExtractor",
    );
    const defaultOption = options.find(([, extractor]) =>
      extractor.kind === "miner"
        ? extractor.tier === (modifiers.minerTier ?? 1)
        : extractor.kind !== "wellExtractor",
    );
    const option =
      source?.extractorId === undefined
        ? wantsWell
          ? wellOption
          : (defaultOption ?? wellOption)
        : options.find(([id]) => id === source.extractorId);
    if (!option) throw new RangeError(`Ungültiger Extraktor für ${itemId}.`);

    const [extractorId, extractor] = option;
    if (wantsWell && extractor.kind !== "wellExtractor") {
      throw new RangeError(
        `Fracking-Satelliten erfordern einen Fracking-Förderer für ${itemId}.`,
      );
    }
    const machineId = extractor.clockFrom ?? extractorId;
    const locked = [...new Set([extractorId, machineId])].filter(
      (id) => !buildings.has(id),
    );
    if (locked.length > 0) {
      for (const buildingId of locked)
        missing.push({ kind: "building", itemId, buildingId });
      return true;
    }
    // Water always has its fixed base rate, independent of global purity.
    const purity =
      extractor.kind === "water"
        ? "normal"
        : (source?.purity ?? modifiers.purity ?? "normal");
    const rate = extractor.ratesPerMinute[purity];
    if (rate === undefined)
      throw new RangeError(`Ungültige Reinheit für ${extractorId}: ${purity}.`);
    const satellitesPerWell =
      extractor.kind === "wellExtractor"
        ? (source?.satellitesPerWell ?? { [purity]: 4 })
        : undefined;
    const well = satellitesPerWell && wellRates(extractor, satellitesPerWell);
    const count = source?.count;
    if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) {
      throw new RangeError(
        `Ungültige Anzahl an Förderstellen für ${itemId}: ${count}.`,
      );
    }
    const machine = gameData.machines[machineId];
    stages.set(
      itemId,
      configureStage(
        {
          identity: {
            kind: "extraction",
            itemId,
            extractorId,
            ...(satellitesPerWell && {
              satellitesPerWell: { ...satellitesPerWell },
            }),
          },
          machineId,
          inputs: {},
          outputs: { [itemId]: well?.total ?? rate },
          primaryItemId: itemId,
        },
        machine,
        { min: machine.basePowerMw, max: machine.basePowerMw },
        modifiers,
        links,
        count,
        well && { [itemId]: well.perLink },
      ),
    );
    return true;
  }

  for (const itemId of required) {
    const chosen = request.recipeChoices?.[itemId];
    if (chosen && addRecipe(itemId, chosen, explicitMissing)) continue;
    if (addExtraction(itemId)) continue;

    const primary = primaryRecipes.get(itemId) ?? [];
    const defaults = standardRecipes(itemId, primary);
    if (defaults.length > 0) {
      const candidates = defaults.filter((id) => id !== chosen);
      const preferred =
        candidates.find(
          (id) =>
            recipes.has(id) &&
            gameData.recipes[id].machines.some((machineId) =>
              buildings.has(machineId),
            ),
        ) ?? candidates[0];
      if (preferred && addRecipe(itemId, preferred, missing)) continue;
    }

    // When no default is available, consider unlocked coproduct sources.
    const secondary = standardRecipes(
      itemId,
      secondaryRecipes.get(itemId) ?? [],
    );
    const unavailable: MissingUnlock[] = [];
    let hasSource = false;
    for (const id of secondary) {
      if (id !== chosen && addRecipe(itemId, id, unavailable)) hasSource = true;
    }
    if (!hasSource) missing.push(...unavailable);
    if (!hasSource && defaults.length === 0) {
      for (const recipeId of primary) {
        if (
          gameData.recipes[recipeId].alternate &&
          !recipes.has(recipeId) &&
          recipeId !== chosen
        ) {
          missing.push({ kind: "recipe", itemId, recipeId });
        }
      }
    }
  }

  return { stages: [...stages.values()], explicitMissing, missing };
}
