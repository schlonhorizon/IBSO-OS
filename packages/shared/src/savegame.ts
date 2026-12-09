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
