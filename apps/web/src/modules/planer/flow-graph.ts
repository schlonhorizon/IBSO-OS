import { gameData } from "@ibso/shared/gamedata";
import type {
  PlanRequest,
  PlanResult,
  ProductionStage,
} from "@ibso/shared/planer";

export type FlowNode =
  | { id: string; kind: "stage"; stage: ProductionStage }
  | { id: string; kind: "target"; itemId?: string }
  | {
      id: string;
      kind:
        | "stock"
        | "byproduct"
        | "surplus"
        | "unused"
        | "missing"
        | "shortfall";
      itemId: string;
      perMinute?: number;
    };

export interface FlowEdge {
  from: string;
  to: string;
  itemId: string;
  perMinute: number;
  kind: "material" | "byproduct" | "shortfall";
}

export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

type Port = { node: string; remaining: number };
type Output = Port & { byproduct: boolean };
type Material = { outputs: Output[]; inputs: Map<string, Port> };

// Use the planner's balance tolerance when discarding rounding residues.
const precision = 1e-9;
const target = "target";
const recipeNode = (id: string) => `recipe:${id}`;

export function stageId(stage: ProductionStage) {
  if (stage.kind === "recipe") return recipeNode(stage.recipeId);
  return stage.sourceIndex === undefined
    ? `extraction:${stage.itemId}`
    : `source:${stage.sourceIndex}`;
}

export function buildFlowGraph(
  request: PlanRequest,
  result: PlanResult,
): FlowGraph {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const materials = new Map<string, Material>();

  function material(itemId: string): Material {
    let value = materials.get(itemId);
    if (!value) {
      value = { outputs: [], inputs: new Map() };
      materials.set(itemId, value);
    }
    return value;
  }

  function addItemNode(
    kind:
      | "stock"
      | "byproduct"
      | "surplus"
      | "unused"
      | "missing"
      | "shortfall",
    itemId: string,
    perMinute?: number,
  ) {
    const id = `${kind}:${itemId}`;
    nodes.set(id, { id, kind, itemId, perMinute });
    return id;
  }

  for (const stage of result.stages) {
    const id = stageId(stage);
    nodes.set(id, { id, kind: "stage", stage });
    const primary =
      stage.kind === "recipe"
        ? gameData.recipes[stage.recipeId].outputs[0].id
        : stage.itemId;
    for (const [item, remaining] of Object.entries(stage.outputs)) {
      material(item).outputs.push({
        node: id,
        remaining,
        byproduct: item !== primary,
      });
    }
    for (const [item, remaining] of Object.entries(stage.inputs)) {
      material(item).inputs.set(id, { node: id, remaining });
    }
  }

  const items = Object.keys(result.delivered);
  nodes.set(target, {
    id: target,
    kind: "target",
    itemId: items.length === 1 ? items[0] : undefined,
  });
  for (const [item, remaining] of Object.entries(result.delivered)) {
    material(item).inputs.set(target, { node: target, remaining });
  }

  // The engine assigns stock to individual recipes and to direct delivery.
  // Keep those assignments before pairing up the remaining stage balances.
  for (const { itemId, recipeId, perMinute } of result.inputAllocations) {
    const from = addItemNode("stock", itemId);
    const to = recipeId ? recipeNode(recipeId) : target;
    const input = material(itemId).inputs.get(to);
    if (input) input.remaining -= perMinute;
    edges.push({ from, to, itemId, perMinute, kind: "material" });
  }
  for (const [itemId, perMinute] of Object.entries(result.unusedInputs)) {
    edges.push({
      from: addItemNode("stock", itemId),
      to: addItemNode(
        request.sources === undefined ? "unused" : "surplus",
        itemId,
      ),
      itemId,
      perMinute,
      kind: "material",
    });
  }

  for (const [itemId, { outputs, inputs }] of materials) {
    // Reuse coproducts before drawing more from the primary producers.
    outputs.sort((a, b) => Number(b.byproduct) - Number(a.byproduct));
    for (const output of outputs) {
      const kind = output.byproduct ? "byproduct" : "material";
      for (const input of inputs.values()) {
        const perMinute = Math.min(input.remaining, output.remaining);
        if (perMinute <= precision) continue;
        input.remaining -= perMinute;
        output.remaining -= perMinute;
        edges.push({
          from: output.node,
          to: input.node,
          itemId,
          perMinute,
          kind,
        });
      }
      if (output.remaining > precision) {
        edges.push({
          from: output.node,
          to: addItemNode(output.byproduct ? "byproduct" : "surplus", itemId),
          itemId,
          perMinute: output.remaining,
          kind,
        });
      }
    }
  }

  // The material diagnosis is a separate solve. Its rates are additional
  // requirements and cannot be assigned to stages of the actual plan.
  for (const [item, rate] of Object.entries(result.missingMaterials)) {
    addItemNode("missing", item, rate);
  }
  for (const item of result.missingInputs) addItemNode("missing", item);
  for (const [itemId, perMinute] of Object.entries(result.shortfall)) {
    edges.push({
      from: addItemNode("shortfall", itemId),
      to: target,
      itemId,
      perMinute,
      kind: "shortfall",
    });
  }
  return { nodes: [...nodes.values()], edges };
}
