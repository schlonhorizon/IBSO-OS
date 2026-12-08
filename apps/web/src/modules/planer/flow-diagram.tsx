import type {
  MachineModifiers,
  PlanRequest,
  PlanResult,
  ProductionStage,
} from "@ibso/shared/planer";
import { useMemo } from "react";
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../../ui";
import { buildingName, formatNumber, itemName, rateLabel } from "./catalog";
import { buildFlowGraph, type FlowNode } from "./flow-graph";
import {
  labelHeight,
  labelWidth,
  layoutFlowGraph,
  nodeWidth,
} from "./flow-layout";
import { ItemIcon } from "./item-icon";
import { powerLabel, StageCard, stageTitle } from "./stage-card";
import "./flow-diagram.css";

type SettingsProps = {
  settings: Readonly<Record<string, MachineModifiers>>;
  onChange: (id: string, value: MachineModifiers) => void;
  formId: string;
};

const endpointLabels = {
  stock: "Vorhandener Vorrat",
  target: "Zielausstoß",
  byproduct: "Nebenprodukt",
  surplus: "Überschuss",
  unused: "Ungenutzter Vorrat",
  missing: "Fehlt noch",
  shortfall: "Fehlender Zielausstoß",
};

function nodeName(node: FlowNode) {
  if (node.kind === "stage") return stageTitle(node.stage);
  const label = endpointLabels[node.kind];
  return node.itemId ? `${label} · ${itemName(node.itemId)}` : label;
}

function StageNode({
  stage,
  settings,
  onChange,
  formId,
}: {
  stage: ProductionStage;
} & SettingsProps) {
  const id = stage.kind === "recipe" ? stage.recipeId : stage.itemId;
  const title = stageTitle(stage);
  const alternate = title.startsWith("Alternativ: ");
  const name = alternate ? title.slice("Alternativ: ".length) : title;
  const machine = buildingName(stage.machineId);
  const clocks = stage.runs.map(({ clock }) => clock * 100);
  const min = formatNumber(Math.min(...clocks));
  const max = formatNumber(Math.max(...clocks));
  return (
    <Card className="h-full p-[var(--space-1)]">
      <Dialog>
        <h3>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="planer-flow-stage w-full min-h-[var(--space-6)] justify-items-start p-[var(--space-1)] text-left text-sm"
              aria-label={title}
              title={title}
            >
              {alternate && (
                <span className="text-xs text-fg-dim">Alternativ</span>
              )}
              <span className="line-clamp-3 min-w-0 wrap-anywhere">{name}</span>
            </Button>
          </DialogTrigger>
        </h3>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Durchsatz und Maschineneinstellungen
            </DialogDescription>
          </DialogHeader>
          <StageCard
            stage={stage}
            settings={settings[id]}
            onChange={(value) => onChange(id, value)}
            formId={formId}
            showTitle={false}
          />
        </DialogContent>
      </Dialog>
      <div className="mt-[var(--space-1)] grid gap-[var(--border)] font-mono text-xs leading-tight text-fg">
        <div className="flex items-center gap-[var(--space-1)]">
          <ItemIcon id={stage.machineId} name={machine} />
          <p className="line-clamp-2 min-w-0 wrap-anywhere">
            {formatNumber(stage.machineCount)} × {machine}
          </p>
        </div>
        <p>{min === max ? min : `${min}–${max}`} % Takt</p>
        <p>{powerLabel(stage.powerMw)}</p>
      </div>
    </Card>
  );
}

function EndpointNode({
  node,
}: {
  node: Exclude<FlowNode, { kind: "stage" }>;
}) {
  const diagnostic = node.kind === "missing" || node.kind === "shortfall";
  return (
    <Card
      role="group"
      aria-label={nodeName(node)}
      tabIndex={0}
      className={`planer-flow-endpoint grid h-full content-center gap-[var(--space-1)] p-[var(--space-1)] ${diagnostic ? "border-dashed border-fg-dim" : node.kind === "target" ? "border-strong" : ""}`}
    >
      <h3 className="wrap-anywhere text-xs font-extrabold uppercase text-fg-dim">
        {endpointLabels[node.kind]}
      </h3>
      {node.itemId && (
        <div className="flex items-center gap-[var(--space-1)] text-sm font-bold leading-tight">
          <ItemIcon id={node.itemId} name={itemName(node.itemId)} />
          <span className="min-w-0 wrap-anywhere">{itemName(node.itemId)}</span>
        </div>
      )}
      {node.kind === "missing" && node.perMinute !== undefined && (
        <p className="font-mono text-xs">
          {rateLabel(node.itemId, node.perMinute)}
        </p>
      )}
    </Card>
  );
}

function FlowArrow({
  route,
  from,
  to,
}: {
  route: ReturnType<typeof layoutFlowGraph>["edges"][number];
  from: FlowNode;
  to: FlowNode;
}) {
  const { edge, returning, path, arrow, returnArrow, labelX, labelY } = route;
  const item = itemName(edge.itemId);
  const rate = rateLabel(edge.itemId, edge.perMinute);
  const caption = returning
    ? "Rückführung"
    : edge.kind === "shortfall"
      ? "Fehlmenge"
      : "";
  const label = `${caption ? `${caption} · ` : ""}${item} · ${rate} · von ${nodeName(from)} zu ${nodeName(to)}`;
  return (
    <g className="planer-flow-arrow" data-dashed={Boolean(caption)}>
      <path d={path} />
      <polygon points={arrow} />
      {returnArrow && <polygon points={returnArrow} />}
      <foreignObject
        x={labelX}
        y={labelY}
        width={labelWidth}
        height={labelHeight}
      >
        <Card
          tabIndex={0}
          role="group"
          aria-label={label}
          title={label}
          className="planer-flow-rate grid h-full content-center border-[length:var(--border-mid)] p-[var(--border-mid)]"
        >
          {caption && (
            <p className="text-center text-xs font-bold leading-none">
              {caption}
            </p>
          )}
          <div className="flex items-center gap-[var(--border-mid)]">
            <ItemIcon id={edge.itemId} name={item} />
            <p className="min-w-0 wrap-anywhere font-mono text-xs leading-none tabular-nums">
              {rate}
            </p>
          </div>
        </Card>
      </foreignObject>
    </g>
  );
}

export function FlowDiagram({
  request,
  result,
  settings,
  onChange,
  formId,
}: SettingsProps & { request: PlanRequest; result: PlanResult }) {
  const layout = useMemo(
    () => layoutFlowGraph(buildFlowGraph(request, result)),
    [request, result],
  );
  const nodes = new Map(layout.nodes.map(({ node }) => [node.id, node]));
  const links = new Map<string, typeof layout.edges>();
  for (const route of layout.edges) {
    const list = links.get(route.edge.from) ?? [];
    list.push(route);
    links.set(route.edge.from, list);
  }
  const ordered = [...layout.nodes].sort(
    (a, b) => a.column - b.column || a.y - b.y,
  );
  return (
    <div className="grid min-w-0 gap-[var(--space-1)]">
      <p className="text-sm text-fg-dim">
        Seitlich scrollen, um der Kette zu folgen. Stufe auswählen, um Durchsatz
        und Einstellungen zu öffnen.
      </p>
      {layout.nodes.some(({ node }) => node.kind === "missing") && (
        <p className="text-sm text-fg-dim">
          „Fehlt noch“ zeigt den zusätzlichen Materialbedarf.
        </p>
      )}
      <section
        aria-label="Ablaufdiagramm"
        className="planer-flow-scroll min-w-0 overflow-x-auto border-[length:var(--border)] border-line bg-surface-2"
      >
        <svg
          className="block max-w-none"
          width={layout.width}
          height={layout.height}
        >
          <title>Materialfluss der Berechnung</title>
          {ordered.map(({ node, x, y, height, column }) => (
            <g key={node.id} data-column={column}>
              <foreignObject x={x} y={y} width={nodeWidth} height={height}>
                {node.kind === "stage" ? (
                  <StageNode
                    stage={node.stage}
                    settings={settings}
                    onChange={onChange}
                    formId={formId}
                  />
                ) : (
                  <EndpointNode node={node} />
                )}
              </foreignObject>
              {links.get(node.id)?.map((route) => {
                const to = nodes.get(route.edge.to);
                return (
                  to && (
                    <FlowArrow
                      key={`${route.edge.to}:${route.edge.itemId}`}
                      route={route}
                      from={node}
                      to={to}
                    />
                  )
                );
              })}
            </g>
          ))}
        </svg>
      </section>
    </div>
  );
}
