import { z } from "zod";
import { gameData } from "./gamedata/index.ts";

const gameId = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,120}$/, "Ungültiger Spielschlüssel.");

const saveTier = z.int().min(0).max(9);
const saveGameIds = z.array(gameId).max(1024);
export const saveSnapshotSchema = z
  .strictObject({
    sessionName: z.string().trim().min(1).max(256),
    playDurationSeconds: z.int().min(0).max(0x7fffffff),
    saveDateTime: z.iso.datetime(),
    phase: gameId.refine((id) => Object.hasOwn(gameData.phases, id)).nullable(),
    highestPurchasedTier: saveTier,
    highestAvailableTier: saveTier,
    hubMilestones: saveGameIds,
    mamNodes: saveGameIds,
    alternateRecipes: saveGameIds,
    hardDriveSchematics: saveGameIds,
  })
  .refine((save) => save.highestAvailableTier >= save.highestPurchasedTier);
export type SaveSnapshot = z.infer<typeof saveSnapshotSchema>;

const count = z.int().nonnegative();
const counts = z.record(gameId, count);
const recipeCounts = z.record(gameId, counts);
const playerStats = z.strictObject({
  name: z.string().trim().min(1).max(256),
  accountKey: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  buildings: counts,
  buildingTotal: count,
  visitedAreas: z.array(gameId),
  adaMessages: z.array(gameId),
  favoriteSchematics: z.array(gameId),
  built: counts,
  dismantled: counts,
  ownedVehicles: counts,
  machineRecipes: recipeCounts,
  crafted: counts,
  pickedUp: counts,
});

export const saveStatsSchema = z.strictObject({
  sinkPoints: z.array(z.string().regex(/^\d{1,20}$/)).max(32),
  sinkLevels: z.array(count).max(32),
  machines: counts,
  machineRecipes: recipeCounts,
  powerCircuits: count,
  powerConsumers: count,
  dynamicPowerProducers: count,
  generators: counts,
  vehicles: counts,
  buildings: counts,
  unassignedBuildings: counts,
  built: counts,
  dismantled: counts,
  crafted: counts,
  pickedUp: counts,
  kills: counts,
  nutsConsumed: count,
  lootedDropPods: count,
  dropPodsWithLootFlag: count,
  pendingHardDrives: count,
  destroyedPickups: count,
  resourceDeposits: count,
  emptiedDeposits: count,
  visitedAreas: z.array(gameId),
  discoveredItems: z.array(gameId),
  researchTrees: z.array(gameId),
  players: z.array(playerStats).max(256),
  leaderboard: z.array(
    z.strictObject({ name: z.string().trim().min(1).max(256), points: count }),
  ),
});

export const saveIdSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export const saveUploadSchema = z.strictObject({
  fileName: z
    .string()
    .trim()
    .min(5)
    .max(255)
    .regex(/^[^/\\]+\.sav$/i)
    .refine((value) => [...value].every((char) => char.charCodeAt(0) >= 32)),
  fileHash: z.string().regex(/^[a-f0-9]{64}$/),
  snapshot: saveSnapshotSchema,
  stats: saveStatsSchema,
});

export type SaveStats = z.infer<typeof saveStatsSchema>;
export type SaveUpload = z.infer<typeof saveUploadSchema>;
