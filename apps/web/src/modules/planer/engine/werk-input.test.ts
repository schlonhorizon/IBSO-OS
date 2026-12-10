import {
  calculatePlan,
  type PlanInput,
  planInputSchema,
  sumRates,
  toPlanRequest,
} from "@ibso/shared/planer";
import { describe, expect, it } from "vitest";

const limestone = "Desc_Stone_C";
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
// Bewusst ohne Kalkstein-Quelle: Beton muss aus dem Werk kommen.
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

const betonWerk = { werkId: 4, itemId: concrete, perMinute: 160 };

describe("Werk-Eingang im Plan", () => {
  it("nimmt Werk-Eingänge in das Plan-Format auf, ältere Pläne ohne bleiben gültig", () => {
    expect(planInputSchema.safeParse(plan()).success).toBe(true);
    const parsed = planInputSchema.safeParse(plan({ werkInputs: [betonWerk] }));
    expect(parsed.success).toBe(true);
    expect(parsed.data?.werkInputs).toEqual([betonWerk]);
  });

  it("lehnt doppelte Produkte je Werk, unbekannte Gegenstände und ungültige Mengen ab", () => {
    for (const werkInputs of [
      [betonWerk, betonWerk],
      [{ ...betonWerk, itemId: "Desc_GibtEsNicht_C" }],
      [{ ...betonWerk, perMinute: 0 }],
      [{ ...betonWerk, werkId: 0 }],
    ]) {
      expect(planInputSchema.safeParse(plan({ werkInputs })).success).toBe(
        false,
      );
    }
    // Dasselbe Produkt aus zwei verschiedenen Werken ist erlaubt.
    expect(
      planInputSchema.safeParse(
        plan({ werkInputs: [betonWerk, { ...betonWerk, werkId: 5 }] }),
      ).success,
    ).toBe(true);
  });

  it("übergibt Werk-Eingänge als Vorrat, zusammen mit vorhandenen Inputs", () => {
    const request = toPlanRequest(
      plan({
        existingInputs: [{ itemId: concrete, perMinute: 10 }],
        werkInputs: [betonWerk, { ...betonWerk, werkId: 5, perMinute: 40 }],
      }),
      progress,
    );
    expect(request.mode === "targets" && request.supplies).toEqual({
      [concrete]: 210,
    });
    const inputs = toPlanRequest(
      plan({
        mode: "inputs",
        targetItemId: encasedBeam,
        werkInputs: [betonWerk],
      } as Partial<PlanInput>),
      progress,
    );
    expect(inputs.mode === "inputs" && inputs.inputs).toEqual({
      [concrete]: 160,
    });
  });

  it("summiert Raten je Gegenstand", () => {
    expect(
      sumRates([
        { itemId: "a", perMinute: 1.5 },
        { itemId: "b", perMinute: 2 },
        { itemId: "a", perMinute: 0.5 },
      ]),
    ).toEqual({ a: 2, b: 2 });
  });

  it("liefert Beton aus dem Werk ohne Kalkstein-Aufrechnung", () => {
    // 15 Träger brauchen 90 Beton: das Werk mit 160 pro Minute deckt alles ab.
    const request = toPlanRequest(plan({ werkInputs: [betonWerk] }), progress);
    const result = calculatePlan(request);
    expect(result.status).toBe("complete");
    expect(result.delivered[encasedBeam]).toBeCloseTo(15);
    expect(
      result.stages.some(
        (stage) =>
          stage.kind === "recipe" && stage.recipeId === "Recipe_Concrete_C",
      ),
    ).toBe(false);
    expect(result.missingMaterials).toEqual({});
    expect(result.rawMaterials[limestone] ?? 0).toBe(0);
    expect(
      result.inputAllocations.find((entry) => entry.itemId === concrete)
        ?.perMinute,
    ).toBeCloseTo(90);
    expect(result.unusedInputs[concrete]).toBeCloseTo(70);
  });

  it("deckt einen Mehrbedarf über das Werk hinaus selbst und löst die Werk-Kette nicht auf", () => {
    // 30 Träger brauchen 180 Beton: 160 kommen aus dem Werk, 20 aus 60 Kalkstein.
    const result = calculatePlan(
      toPlanRequest(
        plan({
          targets: [{ itemId: encasedBeam, perMinute: 30 }],
          werkInputs: [betonWerk],
        }),
        progress,
      ),
    );
    expect(result.status).toBe("partial");
    expect(result.missingMaterials[limestone]).toBeCloseTo(60);
    expect(Object.keys(result.missingMaterials)).toEqual([limestone]);
    expect(
      result.inputAllocations.find((entry) => entry.itemId === concrete)
        ?.perMinute,
    ).toBeCloseTo(160);
  });
});
