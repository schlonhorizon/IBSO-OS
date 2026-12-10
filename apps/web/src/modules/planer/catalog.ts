import { gameData } from "@ibso/shared/gamedata";
import type { Progress, ProgressCategory } from "@ibso/shared/planer";
import { normalizeSearchText } from "../../ui/normalize-search";
import localizedNames from "./names-de.json";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 });
const itemCollator = new Intl.Collator("de");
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

/** Bild eines Gegenstands unter `public/planer`. */
export function itemIconSrc(id: string) {
  return `/planer/${encodeURIComponent(id)}.webp`;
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

const extractedItems = new Set(
  Object.values(gameData.extraction).flatMap(({ resources }) => resources),
);
const manufacturingInputs = new Set<string>();
const recipesByOutput = new Map<string, string[]>();
for (const [id, recipe] of Object.entries(gameData.recipes)) {
  if (
    recipe.kind !== "manufacturing" ||
    !recipe.machines.length ||
    recipe.seconds === null
  )
    continue;
  for (const { id: output } of recipe.outputs) {
    const recipes = recipesByOutput.get(output) ?? [];
    recipes.push(id);
    recipesByOutput.set(output, recipes);
  }
  for (const { id: input } of recipe.inputs) manufacturingInputs.add(input);
}
export const plannerItems = Object.keys(gameData.items).sort((a, b) =>
  itemCollator.compare(itemName(a), itemName(b)),
);

const itemGroups = [
  "Rohstoffe und Fundstücke",
  "Zwischenprodukte",
  "Endprodukte",
  "Flüssigkeiten und Gase",
] as const;
type ItemGroup = (typeof itemGroups)[number];

function itemGroup(id: string): ItemGroup {
  if (gameData.items[id]?.form !== "solid") return "Flüssigkeiten und Gase";
  if (extractedItems.has(id) || !recipesByOutput.has(id))
    return "Rohstoffe und Fundstücke";
  return manufacturingInputs.has(id) ? "Zwischenprodukte" : "Endprodukte";
}

export function searchItemGroups(options: readonly string[], search: string) {
  const query = normalizedSearch(search.trim());
  const matches = new Map<ItemGroup, string[]>(
    itemGroups.map((label) => [label, []]),
  );
  for (const id of options) {
    if (normalizedSearch(itemName(id)).includes(query)) {
      matches.get(itemGroup(id))?.push(id);
    }
  }
  return [...matches].filter(([, ids]) => ids.length > 0);
}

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

export const normalizedSearch = normalizeSearchText;

/** Only items where the player has a real choice: two or more unlocked recipes. */
export function choiceOptions(options: ReadonlyMap<string, string[]>) {
  return new Map([...options].filter(([, recipes]) => recipes.length >= 2));
}

export interface RecipeFlow {
  itemId: string;
  perMinute: number;
  byproduct: boolean;
}

export interface RecipeDetails {
  machines: string[];
  inputs: RecipeFlow[];
  outputs: RecipeFlow[];
}

/**
 * Inputs and outputs per minute at 100 % clock, straight from the recipe data.
 * The first output is the main product, as in the flow diagram. Returns
 * undefined when the data has no duration, so nothing is guessed.
 */
export function recipeDetails(recipeId: string): RecipeDetails | undefined {
  const recipe = gameData.recipes[recipeId];
  if (!recipe || recipe.seconds === null) return undefined;
  const { seconds } = recipe;
  const flows = (list: typeof recipe.inputs, mainFirst: boolean) =>
    list.map(({ id, amount }, index) => ({
      itemId: id,
      perMinute: (amount * 60) / seconds,
      byproduct: mainFirst && index > 0,
    }));
  return {
    machines: recipe.machines,
    inputs: flows(recipe.inputs, false),
    outputs: flows(recipe.outputs, true),
  };
}
