import { werkPlanInputSchema } from "@ibso/shared";
import {
  calculatePlan,
  type PlanInput,
  toPlanRequest,
} from "@ibso/shared/planer";
import { describe, expect, it } from "vitest";
import { buildWerkPlanInput, werkPlanStages } from "./werk-transfer";

const concrete = "Desc_Cement_C";
const encasedBeam = "Desc_SteelPlateReinforced_C";
const iron = "Desc_OreIron_C";
const coal = "Desc_Coal_C";
const miner = "Build_MinerMk1_C";
const progress = {
  recipeIds: [
    "Recipe_EncasedIndustrialBeam_C",
    "Recipe_Concrete_C",
    "Recipe_SteelBeam_C",
    "Recipe_IngotSteel_C",
    "Recipe_IngotIron_C",
    "Recipe_IronPlate_C",
    "Recipe_IronRod_C",
  ],
  buildingIds: [
    miner,
    "Build_AssemblerMk1_C",
    "Build_ConstructorMk1_C",
    "Build_FoundryMk1_C",
    "Build_SmelterMk1_C",
    "Build_ConveyorBeltMk1_C",
  ],
};
const sources = [iron, coal].map((itemId) => ({
  itemId,
  extractorId: miner,
  purity: "normal" as const,
  count: 20,
  clock: 1,
}));

function plan(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    version: 2,
    mode: "targets",
    targets: [{ itemId: encasedBeam, perMinute: 15 }],
    recipeChoices: {},
    modifiers: { stages: {} },
    sources,
    existingInputs: [],
    ...overrides,
  } as PlanInput;
}

function transfer(input: PlanInput, generationMw?: number) {
  const result = calculatePlan(toPlanRequest(input, progress));
  return {
    result,
    body: buildWerkPlanInput({
      planId: 7,
      title: "  Stahlbeton  ",
      input,
      result,
      generationMw,
    }),
  };
}

describe("Übertragung der Planung ans Werk", () => {
  it("überträgt Id, Titel, Stufen, Rohstoffe, Ausgang und Strom", () => {
    const { result, body } = transfer(
      plan({ werkInputs: [{ werkId: 4, itemId: concrete, perMinute: 160 }] }),
      12,
    );
    expect(body.planId).toBe(7);
    expect(body.title).toBe("Stahlbeton");
    expect(body.outputs).toEqual([
      { product: encasedBeam, rate: 15, byproduct: false, reserve: 0 },
    ]);
    expect(body.power).toEqual({
      consumptionMw: Math.round(result.powerMw.max * 100) / 100,
      generationMw: 12,
    });
    expect(body.power.consumptionMw).toBeGreaterThan(0);
    // Eisenerz und Kohle werden gefördert: sie sind Eingänge des Werks.
    expect(body.inputs.map(({ product }) => product).sort()).toEqual(
      [coal, iron].sort(),
    );
    expect(body.stages.length).toBeGreaterThan(2);
    for (const stage of body.stages) {
      expect(Number.isInteger(stage.count)).toBe(true);
      expect(stage.clockPercent).toBeGreaterThanOrEqual(1);
      expect(stage.clockPercent).toBeLessThanOrEqual(250);
    }
    expect(
      body.stages.find(
        ({ recipe }) => recipe === "Recipe_EncasedIndustrialBeam_C",
      ),
    ).toMatchObject({
      machine: "Build_AssemblerMk1_C",
      recipeName: expect.any(String),
      machineName: expect.any(String),
    });
    expect(werkPlanInputSchema.safeParse(body).success).toBe(true);
  });

  it("macht Werk-Eingänge zu Lieferungen und nicht zu Rohstoffen", () => {
    const { body } = transfer(
      plan({ werkInputs: [{ werkId: 4, itemId: concrete, perMinute: 160 }] }),
    );
    // Der Stahlbetonträger braucht 90/min Beton; mehr bezieht das Werk nicht.
    expect(body.deliveries).toEqual([
      { fromWerkId: 4, product: concrete, rate: 90 },
    ]);
    expect(body.inputs.map(({ product }) => product)).not.toContain(concrete);
    expect(werkPlanInputSchema.safeParse(body).success).toBe(true);
  });

  it("teilt genutzte Mengen auf mehrere Werke im Verhältnis der Angebote auf", () => {
    const { body } = transfer(
      plan({
        werkInputs: [
          { werkId: 4, itemId: concrete, perMinute: 60 },
          { werkId: 5, itemId: concrete, perMinute: 180 },
        ],
      }),
    );
    expect(body.deliveries).toEqual([
      { fromWerkId: 4, product: concrete, rate: 22.5 },
      { fromWerkId: 5, product: concrete, rate: 67.5 },
    ]);
  });

  it("zählt vorhandene Inputs als Eingänge und führt Werk-Anteile getrennt", () => {
    const { body } = transfer(
      plan({
        existingInputs: [{ itemId: concrete, perMinute: 30 }],
        werkInputs: [{ werkId: 4, itemId: concrete, perMinute: 30 }],
      }),
    );
    // 90/min Bedarf: 30 vorhanden, 30 aus dem Werk, Rest wird nicht gedeckt.
    expect(body.deliveries).toEqual([
      { fromWerkId: 4, product: concrete, rate: 30 },
    ]);
    expect(body.inputs).toEqual(
      expect.arrayContaining([{ product: concrete, rate: 30 }]),
    );
  });

  it("überträgt keine Lieferung, die der Plan nicht nutzt", () => {
    const { body } = transfer(
      plan({
        targets: [{ itemId: "Desc_IronPlate_C", perMinute: 20 }],
        werkInputs: [{ werkId: 4, itemId: concrete, perMinute: 160 }],
      }),
    );
    expect(body.deliveries).toEqual([]);
  });

  it("führt nicht weiterverwendete Nebenprodukte als Ausgang mit Markierung", () => {
    const input = plan({
      targets: [{ itemId: "Desc_Plastic_C", perMinute: 20 }],
      sources: [
        {
          itemId: "Desc_LiquidOil_C",
          extractorId: "Build_OilPump_C",
          purity: "normal",
          count: 6,
          clock: 1,
        },
      ],
    });
    const widened = {
      recipeIds: ["Recipe_Plastic_C"],
      buildingIds: ["Build_OilPump_C", "Build_OilRefinery_C"],
    };
    const result = calculatePlan(toPlanRequest(input, widened));
    const body = buildWerkPlanInput({
      planId: 1,
      title: "Kunststoff",
      input,
      result,
    });
    const byproducts = body.outputs.filter(({ byproduct }) => byproduct);
    expect(Object.keys(result.byproducts)).toContain("Desc_HeavyOilResidue_C");
    expect(byproducts).toEqual([
      {
        product: "Desc_HeavyOilResidue_C",
        rate: expect.closeTo(result.surplus.Desc_HeavyOilResidue_C, 2),
        byproduct: true,
        reserve: 0,
      },
    ]);
    expect(body.outputs[0]).toMatchObject({
      product: "Desc_Plastic_C",
      byproduct: false,
    });
    expect(werkPlanInputSchema.safeParse(body).success).toBe(true);
  });

  it("fasst gleiche Maschinen, Rezepte und Takte zusammen", () => {
    const result = calculatePlan(toPlanRequest(plan(), progress));
    const stages = werkPlanStages(result.stages);
    const keys = stages.map(
      ({ machine, recipe, clockPercent }) =>
        `${machine}|${recipe}|${clockPercent}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(werkPlanStages([])).toEqual([]);
  });
});
