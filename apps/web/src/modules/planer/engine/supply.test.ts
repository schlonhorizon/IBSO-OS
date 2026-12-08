import { calculatePlan, type ExtractionSource } from "@ibso/shared/planer";
import { describe, expect, it } from "vitest";

const iron = "Desc_OreIron_C";
const coal = "Desc_Coal_C";
const limestone = "Desc_Stone_C";
const concrete = "Desc_Cement_C";
const encasedBeam = "Desc_SteelPlateReinforced_C";
const ironIngot = "Desc_IronIngot_C";
const ironPlate = "Desc_IronPlate_C";
const ironRod = "Desc_IronRod_C";
const steelIngot = "Desc_SteelIngot_C";
const oil = "Desc_LiquidOil_C";
const water = "Desc_Water_C";
const nitrogen = "Desc_NitrogenGas_C";
const miner = "Build_MinerMk1_C";
const oilPump = "Build_OilPump_C";
const waterPump = "Build_WaterPump_C";
const wellExtractor = "Build_FrackingExtractor_C";
const pressurizer = "Build_FrackingSmasher_C";
const encasedRecipe = "Recipe_EncasedIndustrialBeam_C";
const progress = {
  recipeIds: [
    encasedRecipe,
    "Recipe_Concrete_C",
    "Recipe_SteelBeam_C",
    "Recipe_IngotSteel_C",
    "Recipe_IngotIron_C",
    "Recipe_IronPlate_C",
    "Recipe_IronRod_C",
  ],
  buildingIds: [
    miner,
    oilPump,
    waterPump,
    wellExtractor,
    pressurizer,
    "Build_AssemblerMk1_C",
    "Build_ConstructorMk1_C",
    "Build_FoundryMk1_C",
    "Build_SmelterMk1_C",
    "Build_ConveyorBeltMk1_C",
    "Build_Pipeline_C",
  ],
};

function source(
  itemId: string,
  fields: Partial<ExtractionSource> = {},
): ExtractionSource {
  return {
    itemId,
    extractorId: miner,
    purity: "normal",
    count: 1,
    clock: 1,
    ...fields,
  };
}

describe("Förderquellen und vorhandene Inputs", () => {
  const steelSources = [source(iron, { count: 7 }), source(coal, { count: 7 })];

  it("verwendet 200 Beton pro Minute direkt für Stahlbetonträger", () => {
    // 30 Träger benötigen 180 Beton, 90 Stahlträger und somit je 360 Eisen und Kohle.
    // Von je 7 × 60 Rohstoff und 200 Beton bleiben je 60 Rohstoff und 20 Beton.
    const result = calculatePlan({
      mode: "targets",
      targets: { [encasedBeam]: 30 },
      supplies: { [concrete]: 200 },
      sources: steelSources,
      progress,
    });
    expect(result.status).toBe("complete");
    expect(result.delivered[encasedBeam]).toBeCloseTo(30);
    expect(
      result.stages.some(
        (stage) =>
          stage.kind === "recipe" && stage.recipeId === "Recipe_Concrete_C",
      ),
    ).toBe(false);
    expect(
      result.stages.find(
        (stage) =>
          stage.kind === "recipe" && stage.recipeId === "Recipe_IngotSteel_C",
      )?.inputs,
    ).toEqual({ [iron]: 360, [coal]: 360 });
    expect(result.inputAllocations).toEqual([
      { itemId: concrete, recipeId: encasedRecipe, perMinute: 180 },
    ]);
    expect(result.surplus).toEqual({ [concrete]: 20, [iron]: 60, [coal]: 60 });
    expect(result.missingMaterials).toEqual({});
    expect(result.maximumOutput?.[encasedBeam]).toBeCloseTo(100 / 3);
  });

  it("berechnet aus derselben Versorgung den maximalen Ausstoß", () => {
    // 200 ÷ 6 = 33⅓ Träger, 33⅓ × 3 × 4 = 400 Eisen und 400 Kohle.
    const result = calculatePlan({
      mode: "inputs",
      itemId: encasedBeam,
      inputs: { [concrete]: 200 },
      sources: steelSources,
      progress,
    });
    expect(result.delivered[encasedBeam]).toBeCloseTo(100 / 3);
    expect(result.inputAllocations).toEqual([
      { itemId: concrete, recipeId: encasedRecipe, perMinute: 200 },
    ]);
    expect(result.surplus[iron]).toBeCloseTo(20);
    expect(result.surplus[coal]).toBeCloseTo(20);
  });

  it("summiert vier reine und sechs normale Eisenquellen und ihren Strom", () => {
    // Mk.1: 4 × 120 + 6 × 60 = 840 Eisenerz. 10 × 5 MW = 50 MW.
    const result = calculatePlan({
      mode: "inputs",
      itemId: iron,
      inputs: {},
      progress,
      sources: [
        source(iron, { purity: "pure", count: 4 }),
        source(iron, { count: 6 }),
      ],
    });
    expect(result.delivered).toEqual({ [iron]: 840 });
    expect(result.rawMaterials).toEqual({ [iron]: 840 });
    expect(result.powerMw).toEqual({ min: 50, max: 50 });
    expect(result.stages.map((stage) => stage.machineCount)).toEqual([4, 6]);
  });

  it("liefert ein vorhandenes Ziel direkt und weist den Überschuss aus", () => {
    // 200 verfügbar − 15 geliefert = 185 Beton übrig, 0 Maschinen und 0 MW.
    const result = calculatePlan({
      mode: "targets",
      targets: { [concrete]: 15 },
      supplies: { [concrete]: 200 },
      sources: [],
      progress,
    });
    expect(result.stages).toEqual([]);
    expect(result.powerMw).toEqual({ min: 0, max: 0 });
    expect(result.surplus).toEqual({ [concrete]: 185 });
    expect(result.unusedInputs).toEqual({ [concrete]: 185 });
    expect(result.inputAllocations).toEqual([
      { itemId: concrete, perMinute: 15 },
    ]);
    expect(result.maximumOutput).toEqual({ [concrete]: 200 });
  });

  it("meldet den Rohstoffbedarf für den durch Vorrat ungedeckten Rest", () => {
    // 20 Beton als Ziel − 10 Beton Vorrat = 10 Beton × 3 Kalkstein = 30 fehlend.
    const result = calculatePlan({
      mode: "targets",
      targets: { [concrete]: 20 },
      supplies: { [concrete]: 10 },
      sources: [],
      progress,
    });
    expect(result.status).toBe("partial");
    expect(result.shortfall).toEqual({ [concrete]: 10 });
    expect(result.maximumOutput).toEqual({ [concrete]: 10 });
    expect(result.missingMaterials).toEqual({ [limestone]: 30 });
  });

  it("kombiniert Rohstoffvorrat und Förderung für dieselbe Stufe", () => {
    // 60 gefördert + 15 vorhanden = 75 Barren bei 1:1, zum Ziel 90 fehlen 15 Erz.
    const result = calculatePlan({
      mode: "targets",
      targets: { [ironIngot]: 90 },
      supplies: { [iron]: 15 },
      sources: [source(iron)],
      progress,
    });
    expect(result.delivered[ironIngot]).toBeCloseTo(75);
    expect(result.missingMaterials[iron]).toBeCloseTo(15);
    expect(result.rawMaterials[iron]).toBeCloseTo(75);
    expect(result.inputAllocations).toEqual([
      { itemId: iron, recipeId: "Recipe_IngotIron_C", perMinute: 15 },
    ]);
  });

  it("verbraucht neuen Vorrat auch bei der automatischen Förderung eines alten Zielplans zuerst", () => {
    // 30 Barren brauchen 30 Erz. 20 kommen aus dem Vorrat, 10 aus dem Miner.
    const result = calculatePlan({
      mode: "targets",
      targets: { [ironIngot]: 30 },
      supplies: { [iron]: 20 },
      modifiers: { minerTier: 1, purity: "normal" },
      progress,
    });
    expect(
      result.stages.find((stage) => stage.kind === "extraction")?.outputs[iron],
    ).toBeCloseTo(10);
    expect(result.inputAllocations).toEqual([
      { itemId: iron, recipeId: "Recipe_IngotIron_C", perMinute: 20 },
    ]);
  });

  it("stellt bei ausreichender Förderung nur den Rest nach Vorratsverbrauch her", () => {
    // Ziel 30 Beton − 20 Vorrat = 10 Herstellung aus 30 Kalkstein. 60 ÷ 3 + 20 = 40 maximal.
    const result = calculatePlan({
      mode: "targets",
      targets: { [concrete]: 30 },
      supplies: { [concrete]: 20 },
      sources: [source(limestone)],
      progress,
    });
    expect(
      result.stages.find((stage) => stage.kind === "recipe")?.outputs[concrete],
    ).toBeCloseTo(10);
    expect(
      result.stages.find((stage) => stage.kind === "recipe")?.inputs[limestone],
    ).toBeCloseTo(30);
    expect(result.surplus[limestone]).toBeCloseTo(30);
    expect(result.maximumOutput?.[concrete]).toBeCloseTo(40);
  });

  it("verteilt einen Vorrat auf mehrere Produktionsstufen", () => {
    // 20 Platten verbrauchen 30 Barren, 15 Stangen weitere 15. 45 vorhandene Barren decken beides.
    const result = calculatePlan({
      mode: "targets",
      targets: { [ironPlate]: 20, [ironRod]: 15 },
      supplies: { [ironIngot]: 45 },
      sources: [],
      progress,
    });
    expect(result.inputAllocations).toEqual([
      { itemId: ironIngot, recipeId: "Recipe_IronPlate_C", perMinute: 30 },
      { itemId: ironIngot, recipeId: "Recipe_IronRod_C", perMinute: 15 },
    ]);
    expect(result.stages).toHaveLength(2);
    expect(result.missingMaterials).toEqual({});
  });

  it("erhält bei der Obergrenze das Verhältnis gleichzeitig geplanter Ziele", () => {
    // 10 Platten brauchen 15 Erz und 15 Stangen weitere 15. Eine Quelle mit 60 verdoppelt beide Ziele.
    const result = calculatePlan({
      mode: "targets",
      targets: { [ironPlate]: 10, [ironRod]: 15 },
      sources: [source(iron)],
      progress,
    });
    expect(result.maximumOutput?.[ironPlate]).toBeCloseTo(20);
    expect(result.maximumOutput?.[ironRod]).toBeCloseTo(30);
  });

  it("begrenzt die Ölförderung je Rohr und berechnet Strom mit dem eingestellten Takt", () => {
    // Rein: 240 × 2 = 480 je Pumpe. Rohr Mk.1 lässt je 300 durch. Strom: 2 × 40 × 2^1,321929 = 200 MW.
    const result = calculatePlan({
      mode: "inputs",
      itemId: oil,
      inputs: {},
      progress,
      modifiers: { pipeTier: 1 },
      sources: [
        source(oil, {
          extractorId: oilPump,
          purity: "pure",
          count: 2,
          clock: 2,
        }),
      ],
    });
    expect(result.delivered[oil]).toBeCloseTo(600);
    expect(result.powerMw.max).toBeCloseTo(200);
    expect(result.powerShards).toBe(4);
    expect(result.bottlenecks[0]).toMatchObject({
      requiredPerMinute: 480,
      capacityPerMinute: 300,
    });
  });

  it("berücksichtigt den Bandanschluss pro Miner", () => {
    // 2 reine Miner liefern je 120, aber jedes Band Mk.1 trägt nur 60. Summe 120 bei 10 MW.
    const result = calculatePlan({
      mode: "inputs",
      itemId: iron,
      inputs: {},
      progress,
      modifiers: { beltTier: 1 },
      sources: [source(iron, { purity: "pure", count: 2 })],
    });
    expect(result.delivered[iron]).toBeCloseTo(120);
    expect(result.powerMw.max).toBeCloseTo(10);
  });

  it("berechnet Wasserpumpe und Fracking mit den jeweiligen Anlagenwerten", () => {
    // Wasser: 1 × 120 bei 20 MW. Fracking: 2 × 3 Satelliten × 60 × 0,5 = 180.
    // Je Druckerzeuger 150 × 0,5^1,321929 = 60 MW, insgesamt 120 MW plus Wasser.
    const result = calculatePlan({
      mode: "targets",
      targets: { [nitrogen]: 180, [water]: 120 },
      progress,
      sources: [
        source(water, { extractorId: waterPump }),
        source(nitrogen, {
          extractorId: wellExtractor,
          satellitesPerWell: 3,
          count: 2,
          clock: 0.5,
        }),
      ],
    });
    expect(result.delivered[nitrogen]).toBeCloseTo(180);
    expect(result.delivered[water]).toBeCloseTo(120);
    expect(result.powerMw.max).toBeCloseTo(140);
    expect(
      result.stages.find((stage) => stage.machineId === pressurizer)
        ?.machineCount,
    ).toBe(2);
  });

  it("zeigt eine gesperrte Quelle mit Fehlmenge und ohne Strombedarf", () => {
    // Eine gesperrte Wasserpumpe fördert 0 der angeforderten 120 und braucht 0 MW.
    const result = calculatePlan({
      mode: "targets",
      targets: { [water]: 120 },
      sources: [source(water, { extractorId: waterPump })],
      progress: { ...progress, buildingIds: [] },
    });
    expect(result.delivered[water]).toBe(0);
    expect(result.powerMw.max).toBe(0);
    expect(result.missingMaterials).toEqual({ [water]: 120 });
    expect(result.missingUnlocks).toEqual([
      { kind: "building", itemId: water, buildingId: waterPump },
    ]);
  });

  it("beziffert fehlende Inputs beim Start ohne Ausstoß", () => {
    // 1 Stahlbarren braucht 1 Erz und 1 Kohle. 60 Erz sind vorhanden, 1 Kohle fehlt.
    const result = calculatePlan({
      mode: "inputs",
      itemId: steelIngot,
      inputs: { [iron]: 60 },
      sources: [],
      progress,
    });
    expect(result.delivered[steelIngot]).toBe(0);
    expect(result.missingMaterials).toEqual({ [coal]: 1 });
    expect(result.surplus).toEqual({ [iron]: 60 });
  });
});
