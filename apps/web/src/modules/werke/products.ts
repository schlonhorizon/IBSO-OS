import type { ProductUnit } from "@ibso/shared";
import { gameData } from "@ibso/shared/gamedata";

export interface ProductOption {
  id: string;
  name: string;
  unit: ProductUnit;
}

function unitOf(id: string): ProductUnit {
  return gameData.items[id]?.form === "solid" ? "items" : "m3";
}

/**
 * Produkte für die Auswahl: alles, was Fertigungsrezepte verbrauchen oder
 * erzeugen, plus Rohstoffe aus der Förderung. Flüssigkeiten und Gase in
 * m³/min, alles andere in Stück/min.
 */
function buildOptions(): ProductOption[] {
  const ids = new Set<string>();
  for (const recipe of Object.values(gameData.recipes)) {
    if (recipe.kind !== "manufacturing") continue;
    for (const entry of [...recipe.inputs, ...recipe.outputs]) {
      ids.add(entry.id);
    }
  }
  for (const extractor of Object.values(gameData.extraction)) {
    for (const resource of extractor.resources) ids.add(resource);
  }
  return [...ids]
    .filter((id) => id in gameData.items)
    .map((id) => ({
      id,
      name: gameData.items[id]?.nameDe ?? id,
      unit: unitOf(id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export const PRODUCT_OPTIONS: readonly ProductOption[] = buildOptions();
