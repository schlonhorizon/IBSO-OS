import {
  calculatePlan,
  compareUnlock,
  type PlanResult,
  type Progress,
} from "@ibso/shared/planer";
import { describe, expect, it } from "vitest";

const ironOre = "Desc_OreIron_C";
const ironIngot = "Desc_IronIngot_C";
const ironPlate = "Desc_IronPlate_C";
const ironRod = "Desc_IronRod_C";
const screw = "Desc_IronScrew_C";
const copperOre = "Desc_OreCopper_C";
const water = "Desc_Water_C";
const oil = "Desc_LiquidOil_C";
const nitrogen = "Desc_NitrogenGas_C";
const coal = "Desc_Coal_C";
const bauxite = "Desc_OreBauxite_C";
const limestone = "Desc_Stone_C";
const cement = "Desc_Cement_C";
const scrap = "Desc_AluminumScrap_C";
const sulfuricAcid = "Desc_SulfuricAcid_C";
const silica = "Desc_Silica_C";
const rubber = "Desc_Rubber_C";
const plastic = "Desc_Plastic_C";
const fuel = "Desc_LiquidFuel_C";
const residue = "Desc_HeavyOilResidue_C";
const quantumMatter = "Desc_QuantumEnergy_C";

const smelter = "Build_SmelterMk1_C";
const constructorId = "Build_ConstructorMk1_C";
const refinery = "Build_OilRefinery_C";
const miner = "Build_MinerMk1_C";
const pureMiner = "Build_MinerMk2_C";
const oilPump = "Build_OilPump_C";
const waterPump = "Build_WaterPump_C";
const pressurizer = "Build_FrackingSmasher_C";
const satelliteExtractor = "Build_FrackingExtractor_C";
const belt1 = "Build_ConveyorBeltMk1_C";
const belt2 = "Build_ConveyorBeltMk2_C";
const belt3 = "Build_ConveyorBeltMk3_C";
const pipe1 = "Build_Pipeline_C";
const pipe2 = "Build_PipelineMK2_C";
const converter = "Build_Converter_C";

const ingotRecipe = "Recipe_IngotIron_C";
const plateRecipe = "Recipe_IronPlate_C";
const rodRecipe = "Recipe_IronRod_C";
const screwRecipe = "Recipe_Screw_C";
const castScrew = "Recipe_Alternate_Screw_C";
const ironAlloy = "Recipe_Alternate_IngotIron_C";
const scrapRecipe = "Recipe_AluminumScrap_C";
const aluminaRecipe = "Recipe_AluminaSolution_C";
const concreteRecipe = "Recipe_Concrete_C";
const quantumRecipe = "Recipe_QuantumEnergy_C";
const plasticRecipe = "Recipe_Plastic_C";
const exponent = 1.321929;

const ironProgress: Progress = {
  recipeIds: [ingotRecipe, plateRecipe, rodRecipe, screwRecipe],
  buildingIds: [smelter, constructorId, miner],
};

function recipeStage(plan: PlanResult, recipeId: string) {
  const stage = plan.stages.find(
    (entry) => entry.kind === "recipe" && entry.recipeId === recipeId,
  );
  if (!stage) throw new Error(`Produktionsstufe fehlt: ${recipeId}.`);
  return stage;
}

describe("calculatePlan", () => {
  it("balances the standard recipe chain including extraction and its power", () => {
    // 20 plates need 30 ingots and 30 ore. Miner: 30/60 clock, smelter and constructorId: 100 %.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironPlate]: 20 },
      progress: ironProgress,
    });
    expect(plan.status).toBe("complete");
    expect(plan.delivered).toEqual({ [ironPlate]: 20 });
    expect(plan.rawMaterials).toEqual({ [ironOre]: 30 });
    expect(plan.shortfall).toEqual({});
    expect(recipeStage(plan, plateRecipe)).toMatchObject({
      machineId: constructorId,
      machineCount: 1,
      runs: [
        {
          count: 1,
          clock: 1,
          utilization: 1,
          powerShardsEach: 0,
          somersloopsEach: 0,
        },
      ],
      inputs: { [ironIngot]: 30 },
      outputs: { [ironPlate]: 20 },
      powerMw: { min: 4, max: 4 },
    });
    expect(plan.powerMw.min).toBeCloseTo(8 + 5 * 0.5 ** exponent);
    expect(plan.powerMw.max).toBe(plan.powerMw.min);
  });

  it("defaults to the standard recipe even when an alternate is unlocked", () => {
    // 40 standard screws use 10 rods, which use 10 ingots. Cast Screws would skip the rods.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [screw]: 40 },
      progress: {
        ...ironProgress,
        recipeIds: [...ironProgress.recipeIds, castScrew],
      },
    });
    expect(recipeStage(plan, screwRecipe).inputs).toEqual({ [ironRod]: 10 });
    expect(recipeStage(plan, rodRecipe).outputs[ironRod]).toBeCloseTo(10);
    expect(plan.rawMaterials[ironOre]).toBeCloseTo(10);
  });

  it("uses the chosen alternates with mixed clocks, Shards and Somersloops", () => {
    // Cast Screws: 12.5 ingots -> 50 screws at 100 %, doubled to 100 by a Loop.
    // Clocks 1.5 + 0.5 yield 150 + 50 screws from 25 ingots, with 1 Shard and 2 Loops.
    // Alloy: 75 ingots from 40 iron + 10 copper, so 1/3 clock needs 40/3 + 10/3 ore.
    // Mk.1 miners provide 60/min each, at 2/9 and 1/18 clock.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [screw]: 200 },
      progress: {
        recipeIds: [castScrew, ironAlloy],
        buildingIds: [constructorId, "Build_FoundryMk1_C", miner],
      },
      recipeChoices: { [screw]: castScrew, [ironIngot]: ironAlloy },
      modifiers: {
        stages: { [castScrew]: { clock: 1.5, powerShards: 1, somersloops: 1 } },
      },
    });
    expect(plan.delivered[screw]).toBeCloseTo(200);
    expect(plan.rawMaterials[ironOre]).toBeCloseTo(40 / 3);
    expect(plan.rawMaterials[copperOre]).toBeCloseTo(10 / 3);
    expect(recipeStage(plan, castScrew)).toMatchObject({
      machineCount: 2,
      inputs: { [ironIngot]: 25 },
      runs: [
        { count: 1, clock: 1.5, powerShardsEach: 1, somersloopsEach: 1 },
        { count: 1, clock: 0.5, powerShardsEach: 0, somersloopsEach: 1 },
      ],
    });
    expect(plan.powerShards).toBe(1);
    expect(plan.somersloops).toBe(2);
    const power =
      16 * (1.5 ** exponent + 0.5 ** exponent) +
      16 * (1 / 3) ** exponent +
      5 * ((2 / 9) ** exponent + (1 / 18) ** exponent);
    expect(plan.powerMw.min).toBeCloseTo(power);
    expect(plan.powerMw.max).toBeCloseTo(power);
  });

  it("falls back to the standard recipe and identifies the locked alternate", () => {
    // With Cast Screws locked, 40 screws come from 10 rods at the standard ratio 4:1.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [screw]: 40 },
      progress: ironProgress,
      recipeChoices: { [screw]: castScrew },
    });
    expect(recipeStage(plan, screwRecipe).inputs).toEqual({ [ironRod]: 10 });
    expect(plan.missingUnlocks).toEqual([
      { kind: "recipe", itemId: screw, recipeId: castScrew },
    ]);
  });

  it("reports underdelivery and the missing production building", () => {
    // A smelter can make ingots, but without a constructor all 20 plates are missing.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironPlate]: 20 },
      progress: { ...ironProgress, buildingIds: [smelter, miner] },
    });
    expect(plan.status).toBe("partial");
    expect(plan.shortfall).toEqual({ [ironPlate]: 20 });
    expect(plan.stages).toEqual([]);
    expect(plan.missingUnlocks).toEqual([
      {
        kind: "building",
        itemId: ironPlate,
        recipeId: plateRecipe,
        buildingId: constructorId,
      },
    ]);
  });

  it("maximizes output from finite supplies and reports unused material", () => {
    // 90 ore -> 90 ingots -> 60 plates at ratio 3:2. Copper is unused.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: ironPlate,
      inputs: { [ironOre]: 90, [copperOre]: 20 },
      progress: ironProgress,
    });
    expect(plan.delivered[ironPlate]).toBeCloseTo(60);
    expect(plan.rawMaterials).toEqual({ [ironOre]: 90 });
    expect(plan.unusedInputs).toEqual({ [copperOre]: 20 });
    expect(plan.stages).toHaveLength(2);
    expect(plan.powerMw.max).toBeCloseTo(24);
  });

  it("only uses the supplied material in input mode", () => {
    // At 0 iron input, the unlocked miner cannot add ore in input mode, so output is 0.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: ironPlate,
      inputs: {},
      progress: ironProgress,
    });
    expect(plan.delivered).toEqual({ [ironPlate]: 0 });
    expect(plan.stages).toEqual([]);
    expect(plan.rawMaterials).toEqual({});
  });

  it("balances multiple fully supplied targets", () => {
    // 20 plates need 30 ingots and 15 rods need another 15, with 1:1 smelting.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironPlate]: 20, [ironRod]: 15 },
      progress: ironProgress,
    });
    expect(plan.delivered).toEqual({ [ironPlate]: 20, [ironRod]: 15 });
    expect(plan.rawMaterials[ironOre]).toBeCloseTo(45);
    expect(plan.stages).toHaveLength(4);
  });

  it("allocates a shared shortage deterministically", () => {
    // One ingot fills 1/15 of the rod target or 1/30 of the plate target.
    // 15 of 30 ingots go to rods, and the remaining 15 ingots make 10 plates.
    const targets = { [ironPlate]: 20, [ironRod]: 15 };
    const request = {
      mode: "targets",
      targets,
      supplies: { [ironIngot]: 30 },
      progress: {
        recipeIds: [plateRecipe, rodRecipe],
        buildingIds: [constructorId],
      },
    } as const;
    const plan = calculatePlan(request);
    expect(plan.delivered).toEqual({ [ironPlate]: 10, [ironRod]: 15 });
    expect(plan.shortfall).toEqual({ [ironPlate]: 10 });
    expect(
      calculatePlan({
        ...request,
        targets: { [ironRod]: 15, [ironPlate]: 20 },
      }),
    ).toEqual(plan);
  });

  it("recirculates water between scrap and alumina stages", () => {
    // 360 scrap need 240 alumina and 120 coal, and return 120 water.
    // 240 alumina need 240 bauxite and 360 water, releasing 100 silica.
    // Freshwater: 360 - 120 = 240. All three refineries run at 100 %.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: scrap,
      inputs: { [coal]: 120, [bauxite]: 240, [water]: 240 },
      progress: {
        recipeIds: [scrapRecipe, aluminaRecipe],
        buildingIds: [refinery],
      },
    });
    expect(plan.delivered[scrap]).toBeCloseTo(360);
    expect(plan.rawMaterials[water]).toBeCloseTo(240);
    expect(plan.byproducts[water]).toBeCloseTo(120);
    expect(plan.byproducts[silica]).toBeCloseTo(100);
    expect(plan.surplus[silica]).toBeCloseTo(100);
    expect(plan.surplus[water]).toBeUndefined();
    expect(plan.powerMw.max).toBeCloseTo(90);
  });

  it("reports net missing freshwater in input mode", () => {
    // At 360 scrap/min, alumina takes 360 water and scrap returns 120.
    // With no freshwater, the remaining 240 water/min come from neither available input.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: scrap,
      inputs: { [coal]: 120, [bauxite]: 240 },
      progress: {
        recipeIds: [scrapRecipe, aluminaRecipe],
        buildingIds: [refinery],
      },
    });
    expect(plan.status).toBe("partial");
    expect(plan.delivered[scrap]).toBe(0);
    expect(plan.missingInputs).toEqual([water]);
    expect(plan.missingUnlocks).toEqual([]);
  });

  it("credits full input recycling when diagnosing missing materials", () => {
    // At 100 %, Distilled Silica takes 100 water/min and returns 80 × 1.25 = 100
    // with one Loop. Limestone is available, so only dissolved silica is missing.
    const dissolvedSilica = "Desc_DissolvedSilica_C";
    const recipeId = "Recipe_Alternate_Silica_Distilled_C";
    const plan = calculatePlan({
      mode: "inputs",
      itemId: silica,
      inputs: { [limestone]: 50 },
      progress: { recipeIds: [recipeId], buildingIds: ["Build_Blender_C"] },
      recipeChoices: { [silica]: recipeId },
      modifiers: { stages: { [recipeId]: { somersloops: 1 } } },
    });
    expect(plan.delivered[silica]).toBe(0);
    expect(plan.missingInputs).toEqual([dissolvedSilica]);
  });

  it("balances a self-recycling ingredient", () => {
    // One blender makes 25 cells from 50 ore, 15 concrete and 40 acid.
    // It returns 10 acid, leaving 30 fresh acid. Acid recipe needs 30 sulfur + 30 water.
    const sulfur = "Desc_Sulfur_C";
    const uranium = "Desc_OreUranium_C";
    const cell = "Desc_UraniumCell_C";
    const cellRecipe = "Recipe_UraniumCell_C";
    const plan = calculatePlan({
      mode: "inputs",
      itemId: cell,
      inputs: { [uranium]: 50, [cement]: 15, [sulfur]: 30, [water]: 30 },
      progress: {
        recipeIds: [cellRecipe, "Recipe_SulfuricAcid_C"],
        buildingIds: ["Build_Blender_C", refinery],
      },
    });
    expect(plan.delivered[cell]).toBeCloseTo(25);
    expect(recipeStage(plan, cellRecipe).inputs[sulfuricAcid]).toBeCloseTo(40);
    expect(plan.byproducts[sulfuricAcid]).toBeCloseTo(10);
    expect(plan.surplus[sulfuricAcid]).toBeUndefined();
    expect(plan.rawMaterials[sulfur]).toBeCloseTo(30);
  });

  it("solves a cycle between two explicitly selected alternate recipes", () => {
    // Two plastic refineries turn 60 rubber + 60 fuel into 120 plastic.
    // One rubber refinery turns 30 plastic + 30 fuel back into 60 rubber.
    // Net: 90 fuel -> 90 plastic with 3 × 30 MW; the recycling loop needs starting stock.
    const recycledPlastic = "Recipe_Alternate_Plastic_1_C";
    const recycledRubber = "Recipe_Alternate_RecycledRubber_C";
    const plan = calculatePlan({
      mode: "inputs",
      itemId: plastic,
      inputs: { [fuel]: 90 },
      progress: {
        recipeIds: [recycledPlastic, recycledRubber],
        buildingIds: [refinery],
      },
      recipeChoices: { [plastic]: recycledPlastic, [rubber]: recycledRubber },
    });
    expect(plan.delivered[plastic]).toBeCloseTo(90);
    expect(recipeStage(plan, recycledRubber).outputs[rubber]).toBeCloseTo(60);
    expect(plan.rawMaterials[fuel]).toBeCloseTo(90);
    expect(plan.surplus).toEqual({});
    expect(plan.powerMw.max).toBeCloseTo(90);
  });

  it("can directly target a secondary product", () => {
    // 30 crude oil make 20 plastic and 10 residue. Taking the residue leaves 20 plastic.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: residue,
      inputs: { [oil]: 30 },
      progress: { recipeIds: [plasticRecipe], buildingIds: [refinery] },
    });
    expect(plan.delivered[residue]).toBeCloseTo(10);
    expect(plan.byproducts[residue]).toBeCloseTo(10);
    expect(plan.surplus[plastic]).toBeCloseTo(20);
  });

  it("uses a coproduct when the conventional recipe is locked", () => {
    // At 100 %, 120 bauxite and 180 water produce 120 alumina and 50 silica.
    // The usual quartz-based silica recipe is locked, so the alumina is surplus.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: silica,
      inputs: { [bauxite]: 120, [water]: 180 },
      progress: { recipeIds: [aluminaRecipe], buildingIds: [refinery] },
    });
    expect(plan.delivered[silica]).toBeCloseTo(50);
    expect(plan.surplus.Desc_AluminaSolution_C).toBeCloseTo(120);
    expect(plan.missingUnlocks).toEqual([]);
  });

  it("limits the requested clock by Shards and counts Shards at the actual clocks", () => {
    // One shard caps 250 % at 150 %. 37.5 rods = 15 × (1.5 + 1), so only the first machine needs a Shard.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironRod]: 37.5 },
      supplies: { [ironIngot]: 37.5 },
      progress: ironProgress,
      modifiers: {
        machines: { [constructorId]: { clock: 2.5, powerShards: 1 } },
      },
    });
    expect(recipeStage(plan, rodRecipe).runs.map(({ clock }) => clock)).toEqual(
      [1.5, 1],
    );
    expect(plan.powerShards).toBe(1);
    expect(plan.powerMw.max).toBeCloseTo(4 * (1.5 ** exponent + 1));
  });

  it("overrides individual fields while retaining other machine modifiers", () => {
    // Both constructors have 1 Loop. Plates: 20 × 2 × 1.5 = 60, needs 45 ingots and 1 Shard.
    // Rod stage overrides to 100 %: 15 × 2 × 1 = 30, needs 15 ingots and no Shard.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironRod]: 30, [ironPlate]: 60 },
      supplies: { [ironIngot]: 60 },
      progress: ironProgress,
      modifiers: {
        machines: { [constructorId]: { clock: 1.5, somersloops: 1 } },
        stages: { [rodRecipe]: { clock: 1 } },
      },
    });
    expect(recipeStage(plan, rodRecipe).runs[0]).toMatchObject({
      clock: 1,
      somersloopsEach: 1,
    });
    expect(recipeStage(plan, plateRecipe).runs[0]).toMatchObject({
      clock: 1.5,
      somersloopsEach: 1,
    });
    expect(plan.somersloops).toBe(2);
    expect(plan.powerShards).toBe(1);
    expect(plan.rawMaterials[ironIngot]).toBeCloseTo(60);
  });

  it("calculates a fractional amplification and a variable power range", () => {
    // One Converter Loop adds 50 %: 200 × 1.5 × 0.5 = 150 matter per minute.
    // The recipe draws 100–400 MW × 0.5^1.321929 × 1.5².
    const plan = calculatePlan({
      mode: "targets",
      targets: { [quantumMatter]: 150 },
      progress: { recipeIds: [quantumRecipe], buildingIds: [converter] },
      modifiers: { stages: { [quantumRecipe]: { somersloops: 1 } } },
    });
    expect(recipeStage(plan, quantumRecipe).runs[0].clock).toBeCloseTo(0.5);
    expect(plan.somersloops).toBe(1);
    expect(plan.powerMw.min).toBeCloseTo(100 * 0.5 ** exponent * 1.5 ** 2);
    expect(plan.powerMw.max).toBeCloseTo(400 * 0.5 ** exponent * 1.5 ** 2);
  });

  it("uses the minimum clock with a reduced duty cycle for tiny targets", () => {
    // 0.075 rods/min is 0.5 % effective clock. At the 1 % minimum, use a 50 % duty cycle.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironRod]: 0.075 },
      supplies: { [ironIngot]: 0.075 },
      progress: ironProgress,
    });
    const stage = recipeStage(plan, rodRecipe);
    expect(stage.runs[0].clock).toBe(0.01);
    expect(stage.runs[0].utilization).toBeCloseTo(0.5);
    expect(stage.powerMw.max).toBeCloseTo(4 * 0.01 ** exponent * 0.5);
  });

  it("reports fractional stage activity even below one billionth of a machine", () => {
    // 0.00000001 rods per minute require the same ingot rate and 1e-8/15 constructor equivalents.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironRod]: 1e-8 },
      supplies: { [ironIngot]: 1e-8 },
      progress: ironProgress,
    });
    expect(plan.delivered[ironRod]).toBeCloseTo(1e-8, 14);
    expect(recipeStage(plan, rodRecipe).outputs[ironRod]).toBeCloseTo(1e-8, 14);
    expect(plan.rawMaterials[ironIngot]).toBeCloseTo(1e-8, 14);
  });

  it("limits a pure Mk.2 miner with a Mk.3 belt and reports the shortfall", () => {
    // Pure Mk.2: 240/min at base clock. 2 Shards allow 200 % (480/min).
    // The belt allows 270/min, so 1 node runs at 112.5 %: 1 Shard and 30/min short.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [ironOre]: 300 },
      progress: { recipeIds: [], buildingIds: [pureMiner, belt3] },
      modifiers: {
        minerTier: 2,
        purity: "pure",
        beltTier: 3,
        sources: { [ironOre]: { count: 1 } },
        machines: { [pureMiner]: { powerShards: 2 } },
      },
    });
    expect(plan.delivered[ironOre]).toBeCloseTo(270);
    expect(plan.shortfall[ironOre]).toBeCloseTo(30);
    expect(plan.powerShards).toBe(1);
    expect(plan.powerMw.max).toBeCloseTo(15 * 1.125 ** exponent);
    expect(plan.bottlenecks).toEqual([
      {
        stageId: ironOre,
        itemId: ironOre,
        direction: "output",
        kind: "belt",
        tier: 3,
        requiredPerMinute: 480,
        capacityPerMinute: 270,
      },
    ]);
  });

  it("falls back to an unlocked pipe and accounts for the capped oil well", () => {
    // Pure oil: 240 × 2 = 480/min at requested clock. Mk.1 caps flow at 300/min.
    // The actual clock is 300/240 = 1.25 and the shortage is 360 - 300 = 60.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [oil]: 360 },
      progress: { recipeIds: [], buildingIds: [oilPump, pipe1] },
      modifiers: {
        pipeTier: 2,
        sources: { [oil]: { count: 1, purity: "pure" } },
        machines: { [oilPump]: { clock: 2 } },
      },
    });
    expect(plan.delivered[oil]).toBeCloseTo(300);
    expect(plan.shortfall[oil]).toBeCloseTo(60);
    expect(plan.powerMw.max).toBeCloseTo(40 * 1.25 ** exponent);
    expect(plan.missingUnlocks).toEqual([
      { kind: "building", buildingId: pipe2 },
    ]);
    expect(plan.bottlenecks[0]).toMatchObject({
      kind: "pipe",
      tier: 1,
      capacityPerMinute: 300,
    });
  });

  it("applies transport caps to amplified manufacturing output", () => {
    // Doubled rods at 250 % would be 15 × 2 × 2.5 = 75/min. A 60/min belt
    // caps the constructor at 200 %, using 30 ingots, 2 Shards, and 1 Loop.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: ironRod,
      inputs: { [ironIngot]: 30 },
      progress: {
        ...ironProgress,
        buildingIds: [...ironProgress.buildingIds, belt1],
      },
      modifiers: {
        beltTier: 1,
        stages: { [rodRecipe]: { clock: 2.5, somersloops: 1 } },
      },
    });
    expect(plan.delivered[ironRod]).toBeCloseTo(60);
    expect(plan.powerShards).toBe(2);
    expect(plan.somersloops).toBe(1);
    expect(plan.powerMw.max).toBeCloseTo(16 * 2 ** exponent);
    expect(plan.bottlenecks[0]).toMatchObject({
      direction: "output",
      requiredPerMinute: 75,
      capacityPerMinute: 60,
    });
  });

  it("keeps the fixed water rate at any global resource purity", () => {
    // The water extractor outputs 120 m³/min at 100 %, regardless of deposit purity.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [water]: 120 },
      progress: { recipeIds: [], buildingIds: [waterPump] },
      modifiers: { purity: "impure" },
    });
    expect(plan.rawMaterials).toEqual({ [water]: 120 });
    expect(plan.stages[0].runs[0].clock).toBe(1);
    expect(plan.powerMw.max).toBe(20);
  });

  it("uses one pressurizer for the four default satellites in a well", () => {
    // Four normal satellites provide 4 × 60 = 240 m³/min at 100 %.
    // The single pressurizer draws 150 × 1^1.321929 = 150 MW.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [nitrogen]: 240 },
      progress: {
        recipeIds: [],
        buildingIds: [pressurizer, satelliteExtractor],
      },
      modifiers: { sources: { [nitrogen]: { count: 1 } } },
    });
    expect(plan.delivered[nitrogen]).toBe(240);
    expect(plan.stages).toHaveLength(1);
    expect(plan.stages[0]).toMatchObject({
      kind: "extraction",
      machineId: pressurizer,
      extractorId: satelliteExtractor,
      machineCount: 1,
      satellitesPerWell: { normal: 4 },
      runs: [{ count: 1, clock: 1 }],
    });
    expect(plan.powerMw).toEqual({ min: 150, max: 150 });
  });

  it("uses the configured mixed well and its separate satellite pipes for oil", () => {
    // One impure, one normal and two pure satellites give 30 + 60 + 2 × 120
    // = 330 m³/min. At 150 % the fastest satellite provides 180 m³/min, within
    // Mk.1 capacity (300). The group provides 495 m³/min on 150 × 1.5^1.321929 MW.
    const plan = calculatePlan({
      mode: "targets",
      targets: { [oil]: 495 },
      progress: {
        recipeIds: [],
        buildingIds: [pressurizer, satelliteExtractor, pipe1, oilPump],
      },
      modifiers: {
        pipeTier: 1,
        machines: { [pressurizer]: { clock: 1.5 } },
        sources: {
          [oil]: {
            count: 1,
            satellitesPerWell: { impure: 1, normal: 1, pure: 2 },
          },
        },
      },
    });
    expect(plan.delivered[oil]).toBeCloseTo(495);
    expect(plan.stages[0]).toMatchObject({
      machineId: pressurizer,
      machineCount: 1,
    });
    expect(plan.powerShards).toBe(1);
    expect(plan.powerMw.max).toBeCloseTo(150 * 1.5 ** exponent);
    expect(plan.bottlenecks).toEqual([]);
  });

  it("reports unbounded output when a recipe needs power alone", () => {
    // Each converter adds 200 m³/min with zero material inputs, so there is no finite maximum.
    const plan = calculatePlan({
      mode: "inputs",
      itemId: quantumMatter,
      inputs: {},
      progress: { recipeIds: [quantumRecipe], buildingIds: [converter] },
    });
    expect(plan.status).toBe("unbounded");
  });
});

describe("compareUnlock", () => {
  it("applies an additional recipe to the same plan", () => {
    // 40 ingots yield 40 rods and 160 standard screws or 160 Cast Screws directly.
    // Same throughput, but the Cast Screws plan replaces 40/15 rod constructors and runs at 160/50 clock-equivalents.
    const request = {
      mode: "inputs",
      itemId: screw,
      inputs: { [ironIngot]: 40 },
      progress: ironProgress,
      recipeChoices: { [screw]: castScrew },
    } as const;
    const { before, after } = compareUnlock(request, { recipeId: castScrew });
    expect(before.delivered[screw]).toBeCloseTo(160);
    expect(after.delivered[screw]).toBeCloseTo(160);
    expect(after.stages).toHaveLength(1);
    expect(after.powerMw.max).toBeCloseTo(4 * (3 + 0.2 ** exponent));
    expect(after.missingUnlocks).toEqual([]);
    expect(calculatePlan(request)).toEqual(before);
  });

  it("grants recipes and buildings from one schematic", () => {
    // HUB Upgrade 3 grants Concrete and the Constructor. 45 limestone / 3 = 15 concrete.
    const { before, after } = compareUnlock(
      {
        mode: "inputs",
        itemId: cement,
        inputs: { [limestone]: 45 },
        progress: { recipeIds: [], buildingIds: [] },
      },
      { schematicId: "Schematic_Tutorial2_C" },
    );
    expect(before.delivered[cement]).toBe(0);
    expect(after.delivered[cement]).toBeCloseTo(15);
    expect(recipeStage(after, concreteRecipe).machineId).toBe(constructorId);
  });

  it.each([
    { recipeId: castScrew },
    { schematicId: "Schematic_Alternate_Screw_C" },
  ])("automatically uses Cast Screws unlocked by %j", (unlock) => {
    // 40 ingots yield 160 screws either way. The standard path takes four screw
    // constructors and three rod constructors (2 at 100 %, 1 at 2/3 clock).
    // Cast Screws uses four constructors (3 at 100 %, 1 at 20 %).
    const request = {
      mode: "inputs",
      itemId: screw,
      inputs: { [ironIngot]: 40 },
      progress: ironProgress,
    } as const;
    const { before, after, delta } = compareUnlock(request, unlock);
    expect(before).toEqual(calculatePlan(request));
    expect(recipeStage(after, castScrew).outputs[screw]).toBeCloseTo(160);
    expect(delta.machineCount).toBe(-3);
    expect(delta.delivered).toEqual({});
    expect(delta.rawMaterials).toEqual({});
    expect(delta.powerMw.max).toBeCloseTo(
      4 * (3 + 0.2 ** exponent - 6 - (2 / 3) ** exponent),
    );

    const explicit = compareUnlock(
      { ...request, recipeChoices: { [screw]: screwRecipe } },
      unlock,
    );
    expect(explicit.after).toEqual(explicit.before);
  });

  it("uses a newly unlocked miner within the requested tier limit", () => {
    // A normal node yields 60/min with Mk.1 at 5 MW and 120/min with Mk.2 at 15 MW.
    const request = {
      mode: "targets",
      targets: { [ironOre]: 120 },
      progress: { recipeIds: [], buildingIds: [miner] },
      modifiers: { sources: { [ironOre]: { count: 1 } } },
    } as const;
    const unlock = { schematicId: "Schematic_4-1_C" };
    const { before, after, delta } = compareUnlock(request, unlock);
    expect(before.delivered[ironOre]).toBe(60);
    expect(after.stages[0].machineId).toBe(pureMiner);
    expect(delta.status).toEqual({ before: "partial", after: "complete" });
    expect(delta.delivered).toEqual({ [ironOre]: 60 });
    expect(delta.rawMaterials).toEqual({ [ironOre]: 60 });
    expect(delta.powerMw).toEqual({ min: 10, max: 10 });
    expect(
      compareUnlock(
        {
          ...request,
          modifiers: { ...request.modifiers, minerTier: 1 },
        },
        unlock,
      ).after.delivered[ironOre],
    ).toBe(60);
    expect(
      compareUnlock(
        {
          ...request,
          modifiers: { ...request.modifiers, minerTier: 3 },
        },
        unlock,
      ).delta.delivered[ironOre],
    ).toBe(60);
  });

  it("compares the old and new belt tiers when none was selected", () => {
    // A pure Mk.1 miner yields 120/min. The old belt caps it at 60/min,
    // while Logistics Mk.2 raises the cap to 120/min.
    const request = {
      mode: "targets",
      targets: { [ironOre]: 120 },
      progress: { recipeIds: [], buildingIds: [miner, belt1] },
      modifiers: { purity: "pure", sources: { [ironOre]: { count: 1 } } },
    } as const;
    const unlock = { schematicId: "Schematic_3-2_C" };
    const { before, after, delta } = compareUnlock(request, unlock);
    expect(before.bottlenecks[0]).toMatchObject({
      tier: 1,
      capacityPerMinute: 60,
    });
    expect(after.delivered[ironOre]).toBe(120);
    expect(after.bottlenecks).toEqual([]);
    expect(delta.delivered[ironOre]).toBe(60);

    const explicit = compareUnlock(
      {
        ...request,
        modifiers: { ...request.modifiers, beltTier: 2 },
      },
      unlock,
    );
    expect(explicit.before.missingUnlocks).toEqual([
      { kind: "building", buildingId: belt2 },
    ]);
    expect(explicit.after.delivered[ironOre]).toBe(120);
  });

  it("compares the old and new pipe tiers when none was selected", () => {
    // At 200 % a pure oil well gives 480/min. Mk.1 limits output to 300 and Mk.2 handles 480.
    const { before, after, delta } = compareUnlock(
      {
        mode: "targets",
        targets: { [oil]: 480 },
        progress: { recipeIds: [], buildingIds: [oilPump, pipe1] },
        modifiers: {
          sources: { [oil]: { count: 1, purity: "pure" } },
          machines: { [oilPump]: { clock: 2 } },
        },
      },
      { schematicId: "Schematic_6-5_C" },
    );
    expect(before.delivered[oil]).toBeCloseTo(300);
    expect(after.delivered[oil]).toBeCloseTo(480);
    expect(delta.delivered[oil]).toBeCloseTo(180);
  });
});
