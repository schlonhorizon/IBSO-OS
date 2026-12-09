import { describe, expect, it } from "vitest";
import {
  extractSaveSnapshot,
  readSaveBool,
  readSaveSnapshot,
} from "./extract-snapshot";

const header = {
  sessionName: "Testfabrik",
  playDurationSeconds: 90,
  saveDateTime: "1796602404542",
};

function objectRefs(...paths: string[]) {
  return {
    type: "ArrayProperty",
    values: paths.map((pathName) => ({ pathName })),
  };
}

describe("Spielstand-Auszug", () => {
  it("liest das BoolProperty-Bit und behält Werte aus älteren Property-Tags", () => {
    expect(readSaveBool({ value: false, flags: 0x11 })).toBe(true);
    expect(readSaveBool({ value: true, flags: 0x01 })).toBe(false);
    expect(readSaveBool({ value: true })).toBe(true);
    expect(readSaveBool({ value: false })).toBe(false);
  });

  it("trennt freigeschaltete HUB-Stufen, gekaufte Meilensteine, Forschung und Alternativrezepte", () => {
    const snapshot = extractSaveSnapshot(header, [
      {
        typePath:
          "/Game/FactoryGame/Schematics/Progression/BP_GamePhaseManager.BP_GamePhaseManager_C",
        properties: {
          mCurrentGamePhase: {
            type: "ObjectProperty",
            value: {
              pathName:
                "/Game/FactoryGame/Schematics/Progression/Phase2.GP_Project_Assembly_Phase_2",
            },
          },
        },
      },
      {
        typePath:
          "/Game/FactoryGame/Schematics/Progression/BP_SchematicManager.BP_SchematicManager_C",
        properties: {
          mPurchasedSchematics: objectRefs(
            "/Schematics/Tutorial/Tutorial5.Schematic_Tutorial5_C",
            "/Schematics/Progression/Milestone4.Schematic_4-2_C",
            "/Schematics/Research/Sulfur/Compact.Research_Sulfur_CompactedCoal_C",
            "/Schematics/Alternate/Screw.Schematic_Alternate_Screw_C",
            "/Schematics/Progression/Swatch.CustomizerUnlock_C",
            "/Schematics/ResourceSink/Shop.Schematic_Shop_C",
          ),
        },
      },
      {
        typePath: "/Script/FactoryGame.FGRecipeManager",
        properties: {
          mAvailableRecipes: objectRefs(
            "/Recipes/AlternateRecipes/Coal.Recipe_Alternate_Coal_1_C",
            "/Recipes/AlternateRecipes/Coal.Recipe_Alternate_Coal_1_C",
            "/Recipes/Normal/Coal.Recipe_Coal_C",
          ),
        },
      },
    ]);
    expect(snapshot).toEqual({
      ...header,
      saveDateTime: new Date(Number(header.saveDateTime)).toISOString(),
      phase: "GP_Project_Assembly_Phase_2",
      highestPurchasedTier: 4,
      highestAvailableTier: 6,
      hubMilestones: ["Schematic_Tutorial5_C", "Schematic_4-2_C"],
      mamNodes: ["Research_Sulfur_CompactedCoal_C"],
      alternateRecipes: ["Recipe_Alternate_Coal_1_C"],
      hardDriveSchematics: ["Schematic_Alternate_Screw_C"],
    });
  });

  it("erkennt die fertige Einführung über das korrigierte Aufzug-Flag", () => {
    expect(
      extractSaveSnapshot(header, [
        {
          typePath:
            "/Game/FactoryGame/-Shared/Blueprint/BP_GameState.BP_GameState_C",
          properties: {
            mIsSpaceElevatorBuilt: {
              type: "BoolProperty",
              value: false,
              flags: 0x10,
            },
          },
        },
      ]),
    ).toMatchObject({
      phase: null,
      highestPurchasedTier: 0,
      highestAvailableTier: 2,
    });
  });

  it("unterscheidet Fremdformat, neuere Spielversion und abgebrochene Datei", () => {
    const wrong = new TextEncoder().encode("Das ist kein Spielstand");
    const newer = new Uint32Array([14, 61, 523335]);
    const damaged = new Uint32Array([14, 60, 523335]);
    const report = () => {};
    expect(() => readSaveSnapshot(wrong.buffer, report)).toThrow(
      "Satisfactory-Spielstanddatei",
    );
    expect(() => readSaveSnapshot(newer.buffer, report)).toThrow(
      "zu neuen Spielversion",
    );
    expect(() => readSaveSnapshot(damaged.buffer, report)).toThrow(
      "beschädigt",
    );
  });
});
