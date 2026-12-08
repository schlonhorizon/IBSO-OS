import { z } from "zod";
import { gameData } from "./gamedata/index.ts";
import { isAutomated } from "./planer-engine/catalog.ts";
import type {
  PlanRequest,
  PlanResult,
  Progress,
} from "./planer-engine/types.ts";

export { calculatePlan, compareUnlock } from "./planer-engine/index.ts";
export type * from "./planer-engine/types.ts";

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
const itemRate = z.object({
  itemId,
  perMinute: z
    .number()
    .min(0.001, "Die kleinste Rate ist 0,001 pro Minute.")
    .max(1_000_000, "Die größte Rate ist 1.000.000 pro Minute."),
});
const itemRates = z
  .array(itemRate)
  .min(1, "Bitte füge mindestens einen Gegenstand hinzu.")
  .max(maxPlanItems, "Bitte verwende höchstens zwölf Gegenstände.")
  .refine(
    (rows) => new Set(rows.map((row) => row.itemId)).size === rows.length,
    "Jeder Gegenstand darf nur einmal in der Liste stehen.",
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
  minerTier: z.int().min(1).max(3),
  purity: z.enum(["impure", "normal", "pure"]),
  beltTier: z.int().min(1).max(6).optional(),
  pipeTier: z.int().min(1).max(2).optional(),
});
const planOptions = { recipeChoices, modifiers };

export const planInputSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("targets"), targets: itemRates, ...planOptions }),
  z.object({
    mode: z.literal("inputs"),
    targetItemId: itemId,
    inputs: itemRates,
    ...planOptions,
  }),
]);
export type PlanInput = z.infer<typeof planInputSchema>;

const planName = z
  .string()
  .trim()
  .min(1, "Bitte gib dem Plan einen Namen.")
  .max(100, "Der Name darf höchstens 100 Zeichen lang sein.");

export const createPlanSchema = z.object({
  name: planName,
  input: planInputSchema,
  sourcePlanId: z.int().positive().optional(),
  expectedProgress: z
    .object({
      recipeIds: z.array(gameId).max(Object.keys(gameData.recipes).length),
      buildingIds: z.array(gameId).max(Object.keys(gameData.buildings).length),
    })
    .optional(),
});

export const planIdSchema = z.object({
  id: z.coerce.number().int().positive("Ungültige Plannummer."),
});

export function toPlanRequest(
  input: PlanInput,
  progress: Progress,
): PlanRequest {
  const options = {
    progress,
    recipeChoices: input.recipeChoices,
    modifiers: input.modifiers,
  };
  const toRates = (rows: z.infer<typeof itemRates>) =>
    Object.fromEntries(
      rows.map(({ itemId, perMinute }) => [itemId, perMinute]),
    );
  return input.mode === "targets"
    ? { ...options, mode: "targets", targets: toRates(input.targets) }
    : {
        ...options,
        mode: "inputs",
        itemId: input.targetItemId,
        inputs: toRates(input.inputs),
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
