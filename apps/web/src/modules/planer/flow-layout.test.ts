import { calculatePlan, type PlanRequest } from "@ibso/shared/planer";
import { describe, expect, it } from "vitest";
import { buildFlowGraph, stageId } from "./flow-graph";
import { layoutFlowGraph } from "./flow-layout";

const ore = "Desc_OreIron_C";
const ingot = "Desc_IronIngot_C";
const plate = "Desc_IronPlate_C";
const screw = "Desc_IronScrew_C";
const miner = "Build_MinerMk1_C";
const source = {
  itemId: ore,
  extractorId: miner,
  purity: "normal",
  count: 1,
  clock: 1,
} as const;
const ironProgress = {
  recipeIds: [
    "Recipe_IngotIron_C",
    "Recipe_IronPlate_C",
    "Recipe_IronRod_C",
    "Recipe_Screw_C",
  ],
  buildingIds: [miner, "Build_SmelterMk1_C", "Build_ConstructorMk1_C"],
};

function checkBalances(request: PlanRequest) {
  const result = calculatePlan(request);
  const graph = buildFlowGraph(request, result);
  const sum = (node: string, side: "from" | "to", item: string) =>
    graph.edges
      .filter(
        (edge) =>
          edge[side] === node &&
          edge.itemId === item &&
          edge.kind !== "shortfall",
      )
      .reduce((total, { perMinute }) => total + perMinute, 0);
  for (const stage of result.stages) {
    for (const [item, rate] of Object.entries(stage.inputs)) {
      expect(sum(stageId(stage), "to", item)).toBeCloseTo(rate, 8);
    }
    for (const [item, rate] of Object.entries(stage.outputs)) {
      expect(sum(stageId(stage), "from", item)).toBeCloseTo(rate, 8);
    }
  }
  for (const [item, rate] of Object.entries(result.delivered)) {
    expect(sum("target", "to", item)).toBeCloseTo(rate, 8);
  }
  for (const [item, rate] of Object.entries(result.surplus)) {
    expect(
      sum(`surplus:${item}`, "to", item) + sum(`byproduct:${item}`, "to", item),
    ).toBeCloseTo(rate, 8);
  }
  const layout = layoutFlowGraph(graph);
  const columns = new Map(
    layout.nodes.map(({ node, column }) => [node.id, column]),
  );
  for (const { edge, returning } of layout.edges) {
    const from = columns.get(edge.from) ?? -1;
    const to = columns.get(edge.to) ?? -1;
    if (returning) expect(from).toBeGreaterThanOrEqual(to);
    else expect(from).toBeLessThan(to);
  }
  return { graph, result, layout, columns };
}

describe("Ablaufdiagramm", () => {
  it("ordnet Schrauben aus Eisenerz nach dem längsten Weg ein", () => {
    const { columns, layout } = checkBalances({
      mode: "targets",
      targets: { [screw]: 60 },
      sources: [{ ...source, clock: 0.25 }],
      progress: ironProgress,
    });
    expect(columns.get("source:0")).toBe(0);
    expect(columns.get("recipe:Recipe_IngotIron_C")).toBe(1);
    expect(columns.get("recipe:Recipe_IronRod_C")).toBe(2);
    expect(columns.get("recipe:Recipe_Screw_C")).toBe(3);
    expect(columns.get("target")).toBe(4);
    expect(layout.edges.some(({ returning }) => returning)).toBe(false);
  });

  it("übernimmt aufgeteilte Vorräte und zeichnet die Verzweigung deterministisch", () => {
    const request = {
      mode: "targets",
      targets: { [plate]: 20, [screw]: 40, [ingot]: 5 },
      supplies: { [ingot]: 35 },
      sources: [source],
      progress: ironProgress,
    } satisfies PlanRequest;
    const { graph, result, layout, columns } = checkBalances(request);
    const allocations = result.inputAllocations.map(
      ({ recipeId, perMinute }) => ({
        to: recipeId ? `recipe:${recipeId}` : "target",
        perMinute,
      }),
    );
    expect(allocations).toHaveLength(2);
    expect(
      graph.edges
        .filter(({ from }) => from === `stock:${ingot}`)
        .map(({ to, perMinute }) => ({ to, perMinute })),
    ).toEqual(allocations);
    expect(columns.get(`stock:${ingot}`)).toBe(0);
    expect(columns.get("recipe:Recipe_IronPlate_C")).toBe(1);
    expect(columns.get("recipe:Recipe_IronRod_C")).toBe(2);
    expect(
      layoutFlowGraph(buildFlowGraph(request, calculatePlan(request))),
    ).toEqual(layout);
  });

  it("hält die Mengen eines Recyclingkreislaufs und führt genau eine Kante sichtbar zurück", () => {
    const plastic = "Desc_Plastic_C";
    const rubber = "Desc_Rubber_C";
    const fuel = "Desc_LiquidFuel_C";
    const recycledPlastic = "Recipe_Alternate_Plastic_1_C";
    const recycledRubber = "Recipe_Alternate_RecycledRubber_C";
    const { graph, layout } = checkBalances({
      mode: "inputs",
      itemId: plastic,
      inputs: { [fuel]: 90 },
      sources: [],
      progress: {
        recipeIds: [recycledPlastic, recycledRubber],
        buildingIds: ["Build_OilRefinery_C"],
      },
      recipeChoices: { [plastic]: recycledPlastic, [rubber]: recycledRubber },
    });
    expect(
      graph.edges.filter(({ from }) => from === `stock:${fuel}`),
    ).toHaveLength(2);
    const returns = layout.edges.filter(({ returning }) => returning);
    expect(returns).toHaveLength(1);
    expect(returns[0].edge).toMatchObject({
      from: `recipe:${recycledRubber}`,
      to: `recipe:${recycledPlastic}`,
      itemId: rubber,
    });
    expect(returns[0].edge.perMinute).toBeCloseTo(60);
    expect(returns[0].returnArrow).toBeDefined();
  });

  it("zeigt ein ungenutztes Nebenprodukt getrennt vom Überschuss des Vorrats", () => {
    const plastic = "Desc_Plastic_C";
    const oil = "Desc_LiquidOil_C";
    const residue = "Desc_HeavyOilResidue_C";
    const { graph } = checkBalances({
      mode: "targets",
      targets: { [plastic]: 20 },
      supplies: { [oil]: 50 },
      sources: [],
      progress: {
        recipeIds: ["Recipe_Plastic_C"],
        buildingIds: ["Build_OilRefinery_C"],
      },
    });
    expect(graph.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: `byproduct:${residue}`, perMinute: 10 }),
        expect.objectContaining({
          from: `stock:${oil}`,
          to: `surplus:${oil}`,
          perMinute: 20,
        }),
      ]),
    );
  });

  it("kennzeichnet zusätzlichen Materialbedarf und fehlenden Zielausstoß getrennt vom Materialfluss", () => {
    const { graph } = checkBalances({
      mode: "targets",
      targets: { [screw]: 60 },
      sources: [{ ...source, clock: 0.1 }],
      progress: ironProgress,
    });
    expect(graph.nodes).toContainEqual(
      expect.objectContaining({ kind: "missing", itemId: ore, perMinute: 9 }),
    );
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        kind: "shortfall",
        to: "target",
        itemId: screw,
        perMinute: 36,
      }),
    );
  });
});
