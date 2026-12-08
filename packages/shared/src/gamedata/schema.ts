import { z } from "zod";

const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const ids = z.array(id);
const amount = z.object({ id, amount: z.number().positive() });
const powerRange = z.object({
  min: z.number().nonnegative(),
  max: z.number().nonnegative(),
});

export const gameItemSchema = z.object({
  nameDe: z.string().min(1),
  nameEn: z.string().min(1),
  form: z.enum(["solid", "liquid", "gas"]),
  energyMj: z.number().positive().optional(),
});

export const gameRecipeSchema = z.object({
  kind: z.enum(["manufacturing", "construction", "customization", "inactive"]),
  nameEn: z.string(),
  seconds: z.number().positive().nullable(),
  alternate: z.boolean(),
  machines: ids,
  handStations: ids,
  manualDurationMultiplier: z.number().positive().optional(),
  inputs: z.array(amount),
  outputs: z.array(amount),
  events: ids.optional(),
  powerMw: powerRange.optional(),
  keyOnly: z.literal(true).optional(),
});

export const gameMachineSchema = z.object({
  basePowerMw: z.number().nonnegative(),
  powerRangeMw: powerRange.optional(),
  minClock: z.number().positive(),
  maxClock: z.number().positive(),
  powerShardSlots: z.int().nonnegative(),
  somersloopSlots: z.int().nonnegative(),
  outputBonusPerSomersloop: z.number().nonnegative(),
});

const purity = z.enum(["impure", "normal", "pure"]);
export const gameExtractorSchema = z.object({
  kind: z.enum(["miner", "water", "oil", "wellExtractor"]),
  tier: z.int().positive().optional(),
  resources: ids,
  unit: z.enum(["items", "m3"]),
  ratesPerMinute: z.partialRecord(purity, z.number().positive()),
  clockFrom: id.optional(),
});

export const gameLogisticsSchema = z.object({
  kind: z.enum(["belt", "lift", "pipe"]),
  tier: z.int().positive(),
  ratePerMinute: z.number().positive(),
});

export const gameGeneratorSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("fuel"),
    powerMw: z.number().positive(),
    followsDemand: z.boolean(),
    fuels: z.array(
      amount.extend({
        supplemental: amount.optional(),
        byproduct: amount.optional(),
      }),
    ),
    unitsUnlockedBy: ids.optional(),
  }),
  z.object({
    kind: z.literal("geothermal"),
    cycleSeconds: z.number().positive(),
    powerByPurityMw: z.record(purity, powerRange),
  }),
  z.object({
    kind: z.literal("gridBoost"),
    powerMw: z.number().positive(),
    gridBonus: z.number().nonnegative(),
    fueledGridBonus: z.number().nonnegative(),
    boostFuel: amount,
  }),
]);

export const gameSchematicSchema = z.object({
  kind: z.enum([
    "tutorial",
    "milestone",
    "mam",
    "hardDriveResearch",
    "hardDriveReward",
    "shop",
    "customization",
    "other",
  ]),
  nameEn: z.string(),
  tier: z.int().nonnegative(),
  cost: z.array(amount),
  recipes: ids,
  buildings: ids,
  schematics: ids,
  researchTree: id.optional(),
  unlocksTiers: z.array(z.int().positive()).optional(),
  requiredPhase: id.optional(),
  requires: z
    .array(z.object({ mode: z.enum(["all", "any"]), schematics: ids }))
    .optional(),
  events: ids.optional(),
});

export const gamePhaseSchema = z.object({
  nameEn: z.string().min(1),
  number: z.int().positive(),
  unlocksTiers: z.array(z.int().positive()),
  cost: z.array(amount),
});

export const gameDataSchema = z.object({
  metadata: z.object({
    gameVersion: z.string(),
    gameBuild: z.int().positive(),
    dataAsOf: z.iso.date(),
    source: z.url(),
    sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
    localizationAsOf: z.iso.date(),
  }),
  items: z.record(id, gameItemSchema),
  buildings: z.record(id, z.object({ nameEn: z.string() })),
  recipes: z.record(id, gameRecipeSchema),
  machines: z.record(id, gameMachineSchema),
  extraction: z.record(id, gameExtractorSchema),
  logistics: z.record(id, gameLogisticsSchema),
  generators: z.record(id, gameGeneratorSchema),
  schematics: z.record(id, gameSchematicSchema),
  researchTrees: z.record(id, z.object({ nodes: ids })),
  phases: z.record(id, gamePhaseSchema),
  systemFlags: z.record(id, ids),
  modifiers: z.object({
    powerShardItem: id,
    somersloopItem: id,
    clockBonusPerPowerShard: z.number().positive(),
    defaultPowerShardSlots: z.int().positive(),
    somersloopBaseOutputBonus: z.number().positive(),
    clockPowerExponent: z.number().positive(),
    somersloopPowerExponent: z.number().positive(),
    clockSource: z.url(),
    amplificationSource: z.url(),
  }),
});

export type GameData = z.infer<typeof gameDataSchema>;
export type GameItem = z.infer<typeof gameItemSchema>;
export type GameRecipe = z.infer<typeof gameRecipeSchema>;
export type GameMachine = z.infer<typeof gameMachineSchema>;
export type GameExtractor = z.infer<typeof gameExtractorSchema>;
export type GameLogistics = z.infer<typeof gameLogisticsSchema>;
export type GameGenerator = z.infer<typeof gameGeneratorSchema>;
export type GameSchematic = z.infer<typeof gameSchematicSchema>;
export type GamePhase = z.infer<typeof gamePhaseSchema>;
