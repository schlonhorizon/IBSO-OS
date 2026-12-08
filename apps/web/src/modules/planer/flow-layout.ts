import type { FlowEdge, FlowGraph, FlowNode } from "./flow-graph";

type PositionedNode = {
  node: FlowNode;
  column: number;
  x: number;
  y: number;
  height: number;
};

// SVG coordinates use the eight-point design grid. Card contents and focus
// styles are set separately by the UI components.
const grid = 8;
export const nodeWidth = 19 * grid;
export const labelWidth = 12 * grid;
export const labelHeight = 6 * grid;
const firstPort = 8 * grid;
const portStep = 7 * grid;
const arrowLength = grid;

function layerGraph({ nodes, edges }: FlowGraph) {
  const forward = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  const returning = new Set<FlowEdge>();

  function reaches(start: string, goal: string) {
    const pending = [start];
    const visited = new Set<string>();
    for (const id of pending) {
      if (id === goal) return true;
      if (visited.has(id)) continue;
      visited.add(id);
      pending.push(...(forward.get(id) ?? []));
    }
    return false;
  }

  // Keep the main production chain first so reused coproducts, such as
  // recycled water, become the return leg when they close a cycle.
  const priority = [...edges].sort(
    (a, b) => Number(a.kind === "byproduct") - Number(b.kind === "byproduct"),
  );
  for (const edge of priority) {
    if (reaches(edge.to, edge.from)) returning.add(edge);
    else forward.get(edge.from)?.add(edge.to);
  }

  const incoming = new Map(nodes.map(({ id }) => [id, 0]));
  const columns = new Map(incoming);
  for (const targets of forward.values()) {
    for (const id of targets) incoming.set(id, (incoming.get(id) ?? 0) + 1);
  }
  const ready = nodes
    .filter(({ id }) => incoming.get(id) === 0)
    .map(({ id }) => id);
  for (const id of ready) {
    const next = (columns.get(id) ?? 0) + 1;
    for (const to of forward.get(id) ?? []) {
      columns.set(to, Math.max(columns.get(to) ?? 0, next));
      const remaining = (incoming.get(to) ?? 0) - 1;
      incoming.set(to, remaining);
      if (remaining === 0) ready.push(to);
    }
  }
  const target = nodes.find(({ kind }) => kind === "target");
  const stages = nodes.filter(({ kind }) => kind === "stage");
  if (target) {
    const goalColumn = Math.max(
      1,
      ...columns.values(),
      ...stages.map(({ id }) => (columns.get(id) ?? 0) + 1),
    );
    columns.set(target.id, goalColumn);
  }
  return { columns, returning };
}

export function layoutFlowGraph(graph: FlowGraph) {
  const { columns, returning } = layerGraph(graph);
  const last = Math.max(0, ...columns.values());
  const rows = Array.from({ length: last + 1 }, () => grid);
  const gap = Array.from({ length: last + 2 }, () => 0);
  const inputs = new Map(graph.nodes.map(({ id }) => [id, 0]));
  const outputs = new Map(inputs);

  const routes = graph.edges.map((edge) => {
    const { from, to } = edge;
    const start = columns.get(from) ?? 0;
    const end = columns.get(to) ?? 0;
    const bypass = end !== start + 1 || returning.has(edge);
    const output = outputs.get(from) ?? 0;
    const input = inputs.get(to) ?? 0;
    outputs.set(from, output + 1);
    inputs.set(to, input + 1);
    // Each bend gets a distinct vertical track in a gutter. Links that
    // skip a column or return to an earlier one use a lane below the cards.
    const exitTrack = gap[start + 1]++;
    const entryTrack = bypass ? gap[end]++ : exitTrack;
    return { edge, bypass, exitTrack, entryTrack, input, output };
  });

  function gutterWidth(index: number) {
    return gap[index] === 0 ? grid : labelWidth + (gap[index] + 2) * grid;
  }

  const xs = [gap[0] * grid + grid];
  for (let column = 1; column <= last; column++) {
    xs.push(xs[column - 1] + nodeWidth + gutterWidth(column));
  }

  const nodes = graph.nodes.map((node): PositionedNode => {
    const column = columns.get(node.id) ?? 0;
    const ports = Math.max(inputs.get(node.id) ?? 0, outputs.get(node.id) ?? 0);
    const height = Math.max(
      (node.kind === "stage" ? 21 : 16) * grid,
      firstPort + (ports - 1) * portStep + 4 * grid,
    );
    const y = rows[column];
    rows[column] += height + 3 * grid;
    return { node, column, x: xs[column], y, height };
  });
  const positions = new Map(
    nodes.map((position) => [position.node.id, position]),
  );
  let laneY = Math.max(...rows);

  const edges = routes.map(
    ({ edge, bypass, exitTrack, entryTrack, input, output }) => {
      // Both endpoints are graph nodes by construction.
      const from = positions.get(edge.from) as PositionedNode;
      const to = positions.get(edge.to) as PositionedNode;
      const startX = from.x + nodeWidth;
      const startY = from.y + firstPort + output * portStep;
      const endX = to.x;
      const endY = to.y + firstPort + input * portStep;
      const exitX = startX + labelWidth + (exitTrack + 1) * grid;
      const entryX =
        to.column === 0
          ? grid + entryTrack * grid
          : xs[to.column - 1] +
            nodeWidth +
            labelWidth +
            (entryTrack + 1) * grid;
      const lane = laneY;
      if (bypass) laneY += 3 * grid;

      return {
        edge,
        returning: returning.has(edge),
        labelX: startX + grid / 2,
        labelY: startY - labelHeight / 2,
        path: bypass
          ? `M${startX} ${startY} H${exitX} V${lane} H${entryX} V${endY} H${endX - arrowLength}`
          : `M${startX} ${startY} H${exitX} V${endY} H${endX - arrowLength}`,
        arrow: `${endX},${endY} ${endX - arrowLength},${endY - grid / 2} ${endX - arrowLength},${endY + grid / 2}`,
        returnArrow: returning.has(edge)
          ? `${(entryX + exitX) / 2},${lane} ${(entryX + exitX) / 2 + arrowLength},${lane - grid / 2} ${(entryX + exitX) / 2 + arrowLength},${lane + grid / 2}`
          : undefined,
      };
    },
  );

  return {
    nodes,
    edges,
    width: xs[last] + nodeWidth + gutterWidth(last + 1),
    height: laneY,
  };
}
