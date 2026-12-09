import { gameData } from "@ibso/shared/gamedata";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { choiceOptions, itemName, recipeDetails, recipeName } from "./catalog";
import { unusedChoiceByproducts } from "./choice-byproducts";
import { RecipeDetails } from "./recipe-details";

const withByproduct = Object.entries(gameData.recipes).find(
  ([, recipe]) =>
    recipe.kind === "manufacturing" &&
    recipe.seconds !== null &&
    recipe.outputs.length > 1,
);
if (!withByproduct)
  throw new Error("Kein Rezept mit Nebenprodukt in den Daten");
const [byproductRecipeId, byproductRecipe] = withByproduct;
const byproductId = byproductRecipe.outputs[1].id;

describe("Rezeptwahl: Auswahlliste", () => {
  it("behält nur Gegenstände mit mindestens zwei Rezepten", () => {
    const options = new Map([
      ["Desc_A_C", ["r1"]],
      ["Desc_B_C", ["r1", "r2"]],
      ["Desc_C_C", ["r1", "r2", "r3"]],
    ]);
    expect([...choiceOptions(options).keys()]).toEqual([
      "Desc_B_C",
      "Desc_C_C",
    ]);
  });

  it("liefert für leere oder einelementige Eingaben eine leere Liste", () => {
    expect(choiceOptions(new Map()).size).toBe(0);
    expect(choiceOptions(new Map([["Desc_A_C", ["r1"]]])).size).toBe(0);
  });
});

describe("Rezeptdetails", () => {
  it("rechnet Mengen pro Minute aus den Rezeptdaten und trennt Nebenprodukte", () => {
    const details = recipeDetails(byproductRecipeId);
    const seconds = byproductRecipe.seconds as number;
    expect(details?.outputs[0]).toEqual({
      itemId: byproductRecipe.outputs[0].id,
      perMinute: (byproductRecipe.outputs[0].amount * 60) / seconds,
      byproduct: false,
    });
    expect(details?.outputs[1].byproduct).toBe(true);
    expect(details?.inputs.every((flow) => !flow.byproduct)).toBe(true);
  });

  it("zeigt Nebenprodukte deutlich an", () => {
    const html = renderToStaticMarkup(
      <RecipeDetails recipeId={byproductRecipeId} />,
    );
    expect(html).toContain("Eingaben pro Minute");
    expect(html).toContain("Hauptprodukt pro Minute");
    expect(html).toContain("Nebenprodukte pro Minute");
    expect(html).toContain("Nebenprodukt</span>");
    expect(html).toContain(itemName(byproductId).replace("&", "&amp;"));
    expect(html).toContain("Maschine");
  });

  it("lässt den Nebenprodukt-Abschnitt bei Rezepten ohne Nebenprodukt weg", () => {
    const single = Object.entries(gameData.recipes).find(
      ([, recipe]) =>
        recipe.kind === "manufacturing" &&
        recipe.seconds !== null &&
        recipe.outputs.length === 1,
    );
    const html = renderToStaticMarkup(
      <RecipeDetails recipeId={(single as [string, unknown])[0]} />,
    );
    expect(html).not.toContain("Nebenprodukte pro Minute");
    expect(recipeName(byproductRecipeId)).toBeTruthy();
  });

  it("schätzt nichts bei unbekannten Rezepten", () => {
    expect(recipeDetails("Recipe_Gibt_Es_Nicht_C")).toBeUndefined();
    expect(
      renderToStaticMarkup(<RecipeDetails recipeId="Recipe_Gibt_Es_Nicht_C" />),
    ).toContain("keine Mengen");
  });
});

describe("Hinweis auf ungenutzte Nebenprodukte", () => {
  const stage = {
    kind: "recipe" as const,
    recipeId: byproductRecipeId,
  };
  const result = {
    stages: [stage],
    surplus: { [byproductId]: 4 },
  } as unknown as Parameters<typeof unusedChoiceByproducts>[1];

  it("meldet Nebenprodukte erzwungener Rezepte im Überschuss", () => {
    const request = { recipeChoices: { x: byproductRecipeId } };
    expect(unusedChoiceByproducts(request, result).get(byproductId)).toBe(4);
  });

  it("schweigt ohne Festlegung oder ohne Überschuss", () => {
    expect(unusedChoiceByproducts({}, result).size).toBe(0);
    expect(
      unusedChoiceByproducts(
        { recipeChoices: { x: byproductRecipeId } },
        { ...result, surplus: {} },
      ).size,
    ).toBe(0);
  });
});
