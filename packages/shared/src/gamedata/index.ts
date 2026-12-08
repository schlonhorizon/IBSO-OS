import data from "./data.json" with { type: "json" };
import { type GameData, gameDataSchema } from "./schema.ts";

export * from "./schema.ts";

export const gameData: GameData = gameDataSchema.parse(data);
