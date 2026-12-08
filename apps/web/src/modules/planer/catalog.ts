import { gameData } from "@ibso/shared/gamedata";
import type { Progress, ProgressCategory } from "@ibso/shared/planer";
import localizedNames from "./names-de.json";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });
const names: Record<
  keyof typeof localizedNames,
  Record<string, string>
> = localizedNames;
const olderResearchNames: Record<string, string> = {
  Research_ACarapace_1_C: "Strukturanalyse (eingestellt)",
  Research_ACarapace_2_1_C: "Stachelbewehrung (eingestellt)",
  Research_AOrganisms_1_C: "Objektscanner-Verbesserungen (eingestellt)",
  Research_AOrgans_1_C: "Organische Eigenschaften (eingestellt)",
  Research_Quartz_3_3_C: "Funksteuerung (eingestellt)",
  Research_Quartz_3_C: "Signalsysteme",
  Research_Sulfur_2_C: "Explosive Anwendungen",
  Research_Sulfur_3_2_1_C: "Nobelisk-Sprengstoff (eingestellt)",
  Research_Sulfur_3_2_C: "Nobelisk-Forschung",
  Research_Sulfur_4_2_1_C: "Gewehrpatronen (eingestellt)",
};
export const researchTreeNames: Record<string, string> = {
  BPD_ResearchTree_AlienOrganisms_C: "Außerirdische Organismen",
  BPD_ResearchTree_AlienTech_C: "Außerirdische Technologie",
  BPD_ResearchTree_Caterium_C: "Caterium",
  BPD_ResearchTree_HardDrive_C: "Festplatten",
  BPD_ResearchTree_Mycelia_C: "Myzel",
  BPD_ResearchTree_Nutrients_C: "Nährstoffe",
  BPD_ResearchTree_PowerSlugs_C: "Energieschnecken",
  BPD_ResearchTree_Quartz_C: "Quarz",
  BPD_ResearchTree_Sulfur_C: "Schwefel",
  BPD_ResearchTree_XMas_C: "FICSMAS",
};

export function formatNumber(value: number) {
  return number.format(value);
}

export function itemName(id: string) {
  return gameData.items[id]?.nameDe ?? id;
}

export function rateLabel(id: string, rate: number) {
  const unit = gameData.items[id]?.form === "solid" ? "Stk./min" : "m³/min";
  return `${formatNumber(rate)} ${unit}`;
}

export function recipeName(id: string) {
  return names.recipes[id] ?? gameData.recipes[id]?.nameEn ?? id;
}

export function schematicName(id: string) {
  return (
    names.schematics[id] ??
    olderResearchNames[id] ??
    gameData.schematics[id]?.nameEn ??
    id
  );
}

export function progressName(category: ProgressCategory, id: string) {
  if (category === "alternate") return recipeName(id);
  if (category === "phase")
    return `Phase ${gameData.phases[id].number} abgeschlossen`;
  return schematicName(id);
}

export function buildingName(id: string) {
  const building = gameData.buildings[id];
  // Most machine construction recipes have a localized building descriptor.
  const item = gameData.items[id.replace(/^Build_/, "Desc_")];
  return names.buildings[id] ?? item?.nameDe ?? building?.nameEn ?? id;
}

const productionItems = new Set(
  Object.values(gameData.extraction).flatMap(({ resources }) => resources),
);
const recipesByOutput = new Map<string, string[]>();
for (const [id, recipe] of Object.entries(gameData.recipes)) {
  if (
    recipe.kind !== "manufacturing" ||
    !recipe.machines.length ||
    recipe.seconds === null
  )
    continue;
  for (const { id: output } of recipe.outputs) {
    productionItems.add(output);
    const recipes = recipesByOutput.get(output) ?? [];
    recipes.push(id);
    recipesByOutput.set(output, recipes);
  }
  for (const { id: input } of recipe.inputs) productionItems.add(input);
}
export const plannerItems = [...productionItems].sort((a, b) =>
  itemName(a).localeCompare(itemName(b), "de"),
);

export function recipeOptions(progress: Progress) {
  const recipes = new Set(progress.recipeIds);
  const buildings = new Set(progress.buildingIds);
  const result = new Map<string, string[]>();
  for (const id of plannerItems) {
    const options = recipesByOutput
      .get(id)
      ?.filter(
        (recipeId) =>
          recipes.has(recipeId) &&
          gameData.recipes[recipeId].machines.some((machine) =>
            buildings.has(machine),
          ),
      );
    if (options?.length)
      result.set(
        id,
        options.sort((a, b) =>
          recipeName(a).localeCompare(recipeName(b), "de"),
        ),
      );
  }
  return result;
}

export function normalizedSearch(text: string) {
  return text
    .toLocaleLowerCase("de")
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}
