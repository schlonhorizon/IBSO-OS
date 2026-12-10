import { z } from "zod";
import { gameData } from "./gamedata/index.ts";
import {
  isAutomated,
  isValidExtractionSource,
} from "./planer-engine/catalog.ts";
import type {
  PlanRequest,
  PlanResult,
  Progress,
} from "./planer-engine/types.ts";

export { calculatePlan, compareUnlock } from "./planer-engine/index.ts";
export type * from "./planer-engine/types.ts";
export { type SaveSnapshot, saveSnapshotSchema } from "./savegame.ts";

export const progressCategories = ["phase", "hub", "mam", "alternate"] as const;
export type ProgressCategory = (typeof progressCategories)[number];
export const progressSources = ["manuell", "spielstand"] as const;
export type ProgressSource = (typeof progressSources)[number];

const schematics = Object.entries(gameData.schematics);
export const progressCatalog = {
  phase: Object.keys(gameData.phases).sort(
    (a, b) => gameData.phases[a].number - gameData.phases[b].number,
  ),
  hub: schematics
    .filter(([, schematic]) =>
      ["tutorial", "milestone"].includes(schematic.kind),
    )
    .sort(([, a], [, b]) => a.tier - b.tier || a.nameEn.localeCompare(b.nameEn))
    .map(([id]) => id),
  mam: schematics
    .filter(([, schematic]) => schematic.kind === "mam")
    .map(([id]) => id),
  alternate: Object.keys(gameData.recipes).filter(
    (id) => gameData.recipes[id].alternate,
  ),
} satisfies Record<ProgressCategory, string[]>;

const gameId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,120}$/, "Ungültiger Spielschlüssel.");
const itemId = gameId.refine(
  (id) => Object.hasOwn(gameData.items, id),
  "Der Gegenstand ist in den Spieldaten unbekannt.",
);
const stageId = gameId.refine(
  (id) =>
    Object.hasOwn(gameData.items, id) || Object.hasOwn(gameData.recipes, id),
  "Die Produktionsstufe ist in den Spieldaten unbekannt.",
);

export const progressChangeSchema = z
  .discriminatedUnion("category", [
    z.object({ category: z.literal("phase"), gameId: gameId.nullable() }),
    z.object({
      category: z.enum(["hub", "mam", "alternate"]),
      gameId,
      enabled: z.boolean(),
    }),
  ])
  .refine(
    (change) =>
      change.gameId === null ||
      progressCatalog[change.category].includes(change.gameId),
    "Dieser Eintrag gehört nicht zur ausgewählten Fortschrittskategorie.",
  );
export type ProgressChange = z.infer<typeof progressChangeSchema>;

export interface ProgressEntry {
  category: ProgressCategory;
  gameId: string | null;
  enabled: boolean;
  source: ProgressSource;
  updatedBy: number;
  updatedAt: string;
}

export function resolveProgress(entries: readonly ProgressEntry[]): Progress {
  const purchased = new Set(["Schematic_StartingRecipes_C"]);
  const recipes = new Set<string>();
  const buildings = new Set<string>();
  for (const entry of entries) {
    if (!entry.enabled || !entry.gameId) continue;
    if (entry.category === "alternate") recipes.add(entry.gameId);
    if (entry.category === "hub" || entry.category === "mam")
      purchased.add(entry.gameId);
  }
  // Assembly phases grant access to new HUB tiers. Individual milestones still grant the recipes.
  for (const id of purchased) {
    const schematic = gameData.schematics[id];
    if (!schematic) continue;
    for (const recipeId of schematic.recipes) recipes.add(recipeId);
    for (const buildingId of schematic.buildings) buildings.add(buildingId);
    for (const schematicId of schematic.schematics) purchased.add(schematicId);
  }
  return { recipeIds: [...recipes].sort(), buildingIds: [...buildings].sort() };
}

export const maxPlanItems = 12;
export const maxPlanSources = 64;
const itemRate = z.object({
  itemId,
  perMinute: z
    .number()
    .min(0.001, "Die kleinste Rate ist 0,001 pro Minute.")
    .max(1_000_000, "Die größte Rate ist 1.000.000 pro Minute."),
});
const existingInputs = z
  .array(itemRate)
  .max(maxPlanItems, "Bitte verwende höchstens zwölf Gegenstände.")
  .refine(
    (rows) => new Set(rows.map((row) => row.itemId)).size === rows.length,
    "Jeder Gegenstand darf nur einmal in der Liste stehen.",
  );
/**
 * Lieferung eines bestehenden Werks. Der Planer behandelt sie wie einen
 * Rohstoff und löst die Kette hinter dem Werk nicht auf.
 */
export const planWerkInputSchema = z.object({
  werkId: z.int().positive("Bitte wähle ein Werk."),
  itemId,
  perMinute: itemRate.shape.perMinute,
});
export type PlanWerkInput = z.infer<typeof planWerkInputSchema>;
const werkInputs = z
  .array(planWerkInputSchema)
  .max(maxPlanItems, "Bitte verwende höchstens zwölf Werk-Eingänge.")
  .refine(
    (rows) =>
      new Set(rows.map((row) => `${row.werkId}:${row.itemId}`)).size ===
      rows.length,
    "Jedes Produkt darf je Werk nur einmal in der Liste stehen.",
  );
const itemRates = existingInputs.refine(
  (rows) => rows.length > 0,
  "Bitte füge mindestens einen Gegenstand hinzu.",
);
const recipeChoices = z.record(itemId, gameId).refine(
  (choices) =>
    Object.entries(choices).every(([id, recipeId]) => {
      const recipe = gameData.recipes[recipeId];
      return (
        recipe &&
        isAutomated(recipe) &&
        recipe.outputs.some((output) => output.id === id)
      );
    }),
  "Mindestens ein Rezept passt nicht zum gewählten Gegenstand.",
);
const machineModifiers = z.object({
  clock: z.number().min(0.01).max(2.5).optional(),
  powerShards: z.int().min(0).max(3).optional(),
  somersloops: z.int().min(0).max(4).optional(),
});

const modifiers = z.object({
  stages: z.record(stageId, machineModifiers),
  beltTier: z.int().min(1).max(6).optional(),
  pipeTier: z.int().min(1).max(2).optional(),
});
const purity = z.enum(["impure", "normal", "pure"]);
const legacyExtraction = z.object({ minerTier: z.int().min(1).max(3), purity });
const source = z
  .object({
    itemId,
    extractorId: gameId,
    purity,
    clock: z.number(),
    count: z.int().positive(),
    satellitesPerWell: z.int().positive().optional(),
  })
  .refine(
    isValidExtractionSource,
    "Förderanlage, Reinheit oder Takt passen nicht zur Quelle.",
  );
const planOptions = {
  version: z.literal(2),
  recipeChoices,
  modifiers,
  sources: z
    .array(source)
    .max(maxPlanSources, "Bitte verwende höchstens 64 Quellenzeilen."),
  existingInputs,
  /** Fehlt in älteren Plänen und bedeutet dort: keine Werk-Eingänge. */
  werkInputs: werkInputs.optional(),
  legacyExtraction: legacyExtraction.optional(),
};

export const planInputSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("targets"),
      targets: itemRates,
      ...planOptions,
    }),
    z.object({
      mode: z.literal("inputs"),
      targetItemId: itemId,
      ...planOptions,
    }),
  ])
  .refine(
    (input) => !input.legacyExtraction || input.sources.length === 0,
    "Ein Plan mit automatischer Förderung kann keine eigenen Quellen enthalten.",
  );
export type PlanInput = z.infer<typeof planInputSchema>;

const legacyPlanOptions = {
  version: z.literal(1).optional(),
  recipeChoices,
  modifiers: modifiers.extend(legacyExtraction.shape),
};
const legacyPlanSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("targets"),
    targets: itemRates,
    ...legacyPlanOptions,
  }),
  z.object({
    mode: z.literal("inputs"),
    targetItemId: itemId,
    inputs: itemRates,
    ...legacyPlanOptions,
  }),
]);
export type LegacyPlanInput = z.infer<typeof legacyPlanSchema>;

export function upgradePlanInput(
  input: LegacyPlanInput | PlanInput,
): PlanInput {
  if (input.version === 2) return input;
  const { minerTier, purity, ...modifiers } = input.modifiers;
  const options = {
    version: 2 as const,
    recipeChoices: input.recipeChoices,
    modifiers,
    sources: [],
    legacyExtraction: { minerTier, purity },
  };
  return input.mode === "targets"
    ? {
        ...options,
        mode: "targets",
        targets: input.targets,
        existingInputs: [],
      }
    : {
        ...options,
        mode: "inputs",
        targetItemId: input.targetItemId,
        existingInputs: input.inputs,
      };
}

const planName = z
  .string()
  .trim()
  .min(1, "Bitte gib dem Plan einen Namen.")
  .max(100, "Der Name darf höchstens 100 Zeichen lang sein.");

export const createPlanSchema = z.object({
  name: planName,
  input: z
    .union([planInputSchema, legacyPlanSchema])
    .transform(upgradePlanInput),
  sourcePlanId: z.int().positive().optional(),
  expectedProgress: z
    .object({
      recipeIds: z.array(gameId).max(Object.keys(gameData.recipes).length),
      buildingIds: z.array(gameId).max(Object.keys(gameData.buildings).length),
    })
    .optional(),
});

/**
 * Ändert einen gespeicherten Plan (Name, Eingaben, Summen). Der Fortschritt
 * bleibt der des Plans, es sei denn `expectedProgress` entspricht dem aktuellen
 * Gruppenfortschritt.
 */
export const updatePlanSchema = createPlanSchema.omit({ sourcePlanId: true });

export const planIdSchema = z.object({
  id: z.coerce.number().int().positive("Ungültige Plannummer."),
});

/** Summiert Raten je Gegenstand, etwa vorhandene Inputs und Werk-Lieferungen. */
export function sumRates(
  rows: readonly { itemId: string; perMinute: number }[],
): Record<string, number> {
  const rates: Record<string, number> = {};
  for (const { itemId, perMinute } of rows)
    rates[itemId] = (rates[itemId] ?? 0) + perMinute;
  return rates;
}

export function toPlanRequest(
  storedInput: PlanInput | LegacyPlanInput,
  progress: Progress,
): PlanRequest {
  const input = upgradePlanInput(storedInput);
  const options = {
    progress,
    recipeChoices: input.recipeChoices,
    modifiers: { ...input.modifiers, ...input.legacyExtraction },
    sources: input.legacyExtraction ? undefined : input.sources,
  };
  const inputs = [...input.existingInputs, ...(input.werkInputs ?? [])];
  return input.mode === "targets"
    ? {
        ...options,
        mode: "targets",
        targets: sumRates(input.targets),
        supplies: sumRates(inputs),
      }
    : {
        ...options,
        mode: "inputs",
        itemId: input.targetItemId,
        inputs: sumRates(inputs),
      };
}

export type PlanTotals = Pick<
  PlanResult,
  | "status"
  | "delivered"
  | "rawMaterials"
  | "byproducts"
  | "surplus"
  | "shortfall"
  | "unusedInputs"
  | "powerMw"
  | "powerShards"
  | "somersloops"
> & { machineCount: number };

export function planTotals(result: PlanResult): PlanTotals {
  const {
    status,
    delivered,
    rawMaterials,
    byproducts,
    surplus,
    shortfall,
    unusedInputs,
    powerMw,
    powerShards,
    somersloops,
  } = result;
  return {
    status,
    delivered,
    rawMaterials,
    byproducts,
    surplus,
    shortfall,
    unusedInputs,
    powerMw,
    powerShards,
    somersloops,
    machineCount: result.stages.reduce(
      (count, stage) => count + stage.machineCount,
      0,
    ),
  };
}
