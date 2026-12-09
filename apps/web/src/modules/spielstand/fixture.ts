import type { SaveStats } from "@ibso/shared/savegame";
import type { ArchivedSave } from "./api";

/**
 * Testdaten in der Form des Archivs. Größenordnungen und Schlüssel folgen dem
 * untersuchten IBSO-Spielstand aus docs/spielstand-statistik.md (vier Spieler,
 * Phase 2, HUB-Stufe 6, Sink [13.567.382, 147.000] auf den Stufen [114, 28]).
 */
const hex = (n: number) => String(n).repeat(64).slice(0, 64);

export const stats: SaveStats = {
  sinkPoints: ["13567382", "147000"],
  sinkLevels: [114, 28],
  machines: {
    Build_ConstructorMk1_C: 120,
    Build_SmelterMk1_C: 90,
    Build_AssemblerMk1_C: 60,
    Build_FoundryMk1_C: 20,
    Build_MinerMk1_C: 22,
  },
  machineRecipes: {
    Build_ConstructorMk1_C: { Recipe_IronPlate_C: 70, Recipe_Wire_C: 50 },
    Build_SmelterMk1_C: { Recipe_IngotIron_C: 90 },
  },
  powerCircuits: 4,
  powerConsumers: 410,
  dynamicPowerProducers: 12,
  generators: { Build_GeneratorCoal_C: 18, Build_GeneratorFuel_C: 6 },
  vehicles: { Desc_Truck_C: 5, Desc_Tractor_C: 2, Desc_Explorer_C: 1 },
  buildings: {
    Build_Foundation_8x4_01_C: 3000,
    Build_Wall_Concrete_8x4_C: 1500,
    Build_ConveyorBeltMk1_C: 900,
    Build_ConstructorMk1_C: 120,
  },
  unassignedBuildings: {
    Build_Foundation_8x4_01_C: 400,
    Build_ConveyorBeltMk1_C: 100,
  },
  built: { Build_Foundation_8x4_01_C: 4200, Build_ConveyorBeltMk1_C: 1300 },
  dismantled: { Build_Foundation_8x4_01_C: 700, Build_ConveyorBeltMk1_C: 250 },
  crafted: { Desc_IronPlate_C: 504, Desc_Wire_C: 300 },
  pickedUp: {
    Desc_Crystal_C: 12,
    Desc_Crystal_mk2_C: 6,
    Desc_Crystal_mk3_C: 2,
    Desc_WAT1_C: 14,
    Desc_WAT2_C: 40,
    Desc_HardDrive_C: 7,
  },
  kills: { Creature_Hog_C: 25, Creature_Spitter_C: 10 },
  nutsConsumed: 31,
  lootedDropPods: 7,
  dropPodsWithLootFlag: 6,
  pendingHardDrives: 2,
  destroyedPickups: 100,
  resourceDeposits: 618,
  emptiedDeposits: 42,
  visitedAreas: ["Area_A_C", "Area_B_C", "Area_C_C", "Area_D_C"],
  discoveredItems: ["Desc_IronPlate_C"],
  researchTrees: ["BPD_ResearchTree_AlienOrganisms_C"],
  players: [
    ["Spieler A", 2400, ["Area_A_C", "Area_B_C"], ["ADA_1_C", "ADA_2_C"]],
    [
      "Spieler B",
      1500,
      ["Area_A_C", "Area_B_C", "Area_C_C", "Area_D_C"],
      ["ADA_1_C"],
    ],
    ["Spieler C", 800, ["Area_C_C"], []],
    ["Spieler D", 0, [], []],
  ].map(([name, total, areas, ada], index) => ({
    name: name as string,
    accountKey: hex(index + 1),
    buildings: {
      Build_Foundation_8x4_01_C: Math.round((total as number) * 0.5),
      Build_Wall_Concrete_8x4_C: Math.round((total as number) * 0.3),
      Build_ConveyorBeltMk1_C: Math.round((total as number) * 0.2),
    },
    buildingTotal: total as number,
    visitedAreas: areas as string[],
    adaMessages: ada as string[],
    favoriteSchematics: [],
    built: {},
    dismantled: {},
    ownedVehicles: {},
    machineRecipes: {},
    crafted: {},
    pickedUp: {},
  })),
  leaderboard: [
    { name: "Spieler C", points: 950 },
    { name: "Spieler A", points: 614 },
  ],
};

export function makeSave(
  id: number,
  overrides: Partial<ArchivedSave> = {},
): ArchivedSave {
  return {
    id,
    fileName: `Stand ${id}.sav`,
    fileHash: hex(id),
    savedAt: "2026-12-07T00:13:24.000Z",
    uploadedAt: "2026-12-07T08:00:00.000Z",
    uploaderName: "Leon",
    sessionName: `Sitzung ${id}`,
    playDurationSeconds: 3600 * 100 + 125,
    snapshot: {
      sessionName: `Sitzung ${id}`,
      playDurationSeconds: 3600 * 100 + 125,
      saveDateTime: "2026-12-07T00:13:24.000Z",
      phase: "GP_Project_Assembly_Phase_2",
      highestPurchasedTier: 6,
      highestAvailableTier: 6,
      hubMilestones: Array.from({ length: 33 }, (_, i) => `Schematic_${i}_C`),
      mamNodes: Array.from({ length: 55 }, (_, i) => `Research_${i}_C`),
      alternateRecipes: Array.from(
        { length: 7 },
        (_, i) => `Recipe_Alt_${i}_C`,
      ),
      hardDriveSchematics: ["Recipe_Alt_1_C"],
    },
    stats,
    assignments: stats.players.map(() => ({ playerId: null, profile: null })),
    ...overrides,
  } as ArchivedSave;
}
