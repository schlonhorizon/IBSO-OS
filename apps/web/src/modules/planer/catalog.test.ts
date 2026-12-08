import { gameData } from "@ibso/shared/gamedata";
import { describe, expect, it } from "vitest";
import { itemName, plannerItems, searchItemGroups } from "./catalog";

describe("Gegenstandsauswahl", () => {
  it("listet jeden Gegenstand genau einmal und findet ihn über seinen deutschen Namen", () => {
    const listed = searchItemGroups(plannerItems, "").flatMap(([, ids]) => ids);
    expect(listed.sort()).toEqual(Object.keys(gameData.items).sort());

    for (const id of plannerItems) {
      const found = searchItemGroups(plannerItems, itemName(id));
      expect(found.flatMap(([, ids]) => ids)).toContain(id);
    }
  });

  it("gruppiert nach Form, Förderung und Rezeptverwendung", () => {
    const items = [
      "Desc_Water_C",
      "Desc_OreIron_C",
      "Desc_IronIngot_C",
      "Desc_SpaceElevatorPart_12_C",
    ];
    expect(searchItemGroups(items, "")).toEqual([
      ["Rohstoffe und Fundstücke", ["Desc_OreIron_C"]],
      ["Zwischenprodukte", ["Desc_IronIngot_C"]],
      ["Endprodukte", ["Desc_SpaceElevatorPart_12_C"]],
      ["Flüssigkeiten und Gase", ["Desc_Water_C"]],
    ]);
  });

  it("ignoriert Umlaute und Leerraum und hält sich an die angebotenen Optionen", () => {
    expect(searchItemGroups(plannerItems, "  ROHOL ")).toEqual([
      ["Flüssigkeiten und Gase", ["Desc_LiquidOil_C"]],
    ]);
    expect(searchItemGroups(["Desc_Water_C"], "rohol")).toEqual([]);
  });
});
