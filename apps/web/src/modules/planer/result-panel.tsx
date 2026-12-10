import { gameData } from "@ibso/shared/gamedata";
import {
  type MachineModifiers,
  type PlanRequest,
  type PlanResult,
  type PlanWerkInput,
  type ProductionStage,
  planTotals,
} from "@ibso/shared/planer";
import { useState } from "react";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Panel,
  PanelTitle,
  StatGrid,
  StatItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../ui";
import {
  buildingName,
  formatNumber,
  itemName,
  rateLabel,
  recipeName,
} from "./catalog";
import { unusedChoiceByproducts } from "./choice-byproducts";
import { FlowDiagram } from "./flow-diagram";
import { stageId } from "./flow-graph";
import { ItemIcon } from "./items";
import { powerLabel, RateList, StageCard } from "./stage-card";
import { findSuggestions } from "./suggestions";

export const statusLabels = {
  complete: "Vollständig",
  partial: "Unvollständig",
  unbounded: "Ohne berechenbare Obergrenze",
};

const sourceItems = new Set(
  Object.values(gameData.extraction).flatMap(({ resources }) => resources),
);

function WhatIf({
  request,
  result,
}: {
  request: PlanRequest;
  result: PlanResult;
}) {
  const [analysis, setAnalysis] = useState<{
    result: PlanResult;
    open: boolean;
    suggestions: ReturnType<typeof findSuggestions>;
  }>();
  const current = analysis?.result === result ? analysis : undefined;
  return (
    <Panel className="grid gap-[var(--space-1)] p-[var(--space-2)]">
      <PanelTitle>Was wäre wenn?</PanelTitle>
      <p className="text-sm text-fg-dim">
        Prüft, ob eine einzelne Freischaltung den berechneten Plan verbessert.
      </p>
      <Collapsible
        open={current?.open ?? false}
        onOpenChange={(open) => {
          if (current) setAnalysis({ ...current, open });
          else if (open) {
            setAnalysis({
              result,
              open,
              suggestions: findSuggestions(request, result),
            });
          }
        }}
      >
        <CollapsibleTrigger variant="bar" className="font-bold">
          Freischaltungen vergleichen
        </CollapsibleTrigger>
        {current && (
          <CollapsibleContent className="mt-[var(--space-1)]" role="status">
            {current.suggestions.length > 0 ? (
              <ul className="grid gap-[var(--space-1)]">
                {current.suggestions.map(({ label, detail }) => (
                  <li className="wrap-anywhere" key={label}>
                    <strong>{label}</strong> · {detail}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Für diesen Plan wurde keine Verbesserung durch eine einzelne
                Freischaltung gefunden.
              </p>
            )}
          </CollapsibleContent>
        )}
      </Collapsible>
    </Panel>
  );
}

function productionOrder(stages: readonly ProductionStage[]) {
  const producers = new Map<string, ProductionStage[]>();
  const visited = new Set<ProductionStage>();
  const ordered: ProductionStage[] = [];
  for (const stage of stages) {
    for (const item of Object.keys(stage.outputs)) {
      const matches = producers.get(item) ?? [];
      matches.push(stage);
      producers.set(item, matches);
    }
  }
  function visit(stage: ProductionStage) {
    if (visited.has(stage)) return;
    visited.add(stage);
    for (const item of Object.keys(stage.inputs)) {
      for (const producer of producers.get(item) ?? []) visit(producer);
    }
    ordered.push(stage);
  }
  for (const stage of stages) visit(stage);
  return ordered;
}

export function ResultPanel({
  request,
  result,
  stages,
  onChange,
  formId,
  onAddSource,
  sourceLimitReached,
  werkSupplies = [],
}: {
  request: PlanRequest;
  result: PlanResult;
  stages: Readonly<Record<string, MachineModifiers>>;
  onChange: (id: string, settings: MachineModifiers) => void;
  formId: string;
  onAddSource: (itemId: string) => void;
  sourceLimitReached: boolean;
  /** Eingänge aus Werken, mit Namen des liefernden Werks. */
  werkSupplies?: readonly (PlanWerkInput & { werkName: string })[];
}) {
  const totals = planTotals(result);
  const rates = [
    ["Ausstoß", result.delivered],
    [
      request.mode === "targets" && Object.keys(request.targets).length > 1
        ? "Maximaler Ausstoß im Zielverhältnis"
        : "Maximaler Ausstoß",
      result.maximumOutput ?? {},
    ],
    ["Rohstoffe", result.rawMaterials],
    ["Nebenprodukte", result.byproducts],
    ["Überschuss", result.surplus],
    ["Fehlmenge", result.shortfall],
    [
      "Ungenutzte Inputs",
      request.sources === undefined ? result.unusedInputs : {},
    ],
  ] as const;
  const unusedByproducts = unusedChoiceByproducts(request, result);
  const missing = new Map<string, string | undefined>();
  for (const unlock of result.missingUnlocks) {
    if (unlock.kind === "building") {
      missing.set(buildingName(unlock.buildingId), unlock.buildingId);
    } else {
      const name = recipeName(unlock.recipeId);
      if (!missing.has(name)) missing.set(name, unlock.itemId);
    }
  }

  return (
    <div className="grid min-w-0 gap-[var(--space-2)]">
      <Panel
        accent="blue"
        className="grid gap-[var(--space-2)] p-[var(--space-2)]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-1)]">
          <PanelTitle>Berechnung</PanelTitle>
          <p role="status" className="font-bold text-fg-dim">
            {statusLabels[result.status]}
          </p>
        </div>
        {werkSupplies.length > 0 && (
          <div className="min-w-0 border-t border-line pt-[var(--space-1)]">
            <h3 className="font-bold">Geliefert aus Werken</h3>
            <p className="text-sm text-fg-dim">
              Der Planer rechnet diese Produkte wie Rohstoffe. Die Kette hinter
              dem Werk ist nicht Teil des Plans.
            </p>
            <ul className="grid gap-[var(--space-1)]">
              {werkSupplies.map(({ werkId, werkName, itemId, perMinute }) => (
                <li className="wrap-anywhere" key={`${werkId}:${itemId}`}>
                  {itemName(itemId)} · {rateLabel(itemId, perMinute)} aus „
                  {werkName}“
                </li>
              ))}
            </ul>
          </div>
        )}
        {result.inputAllocations.length > 0 && (
          <div className="min-w-0 border-t border-line pt-[var(--space-1)]">
            <h3 className="font-bold">Verteilung der vorhandenen Inputs</h3>
            <ul className="grid gap-[var(--space-1)]">
              {result.inputAllocations.map(
                ({ itemId, recipeId, perMinute }) => (
                  <li
                    className="wrap-anywhere"
                    key={`${itemId}:${recipeId ?? "target"}`}
                  >
                    {itemName(itemId)} · {rateLabel(itemId, perMinute)} →{" "}
                    {recipeId ? recipeName(recipeId) : "Zielausstoß"}
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
        {unusedByproducts.size > 0 && (
          <div
            role="status"
            className="min-w-0 border-t border-line pt-[var(--space-1)]"
          >
            <h3 className="font-bold">Nebenprodukte ohne Verwendung</h3>
            <p>
              Deine Rezeptwahl erzeugt Nebenprodukte, die im Plan nicht
              weiterverwendet werden und als Überschuss übrig bleiben:
            </p>
            <ul className="grid gap-[var(--space-1)]">
              {[...unusedByproducts].map(([id, rate]) => (
                <li key={id} className="wrap-anywhere">
                  {itemName(id)} · {rateLabel(id, rate)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {Object.keys(result.missingMaterials).length > 0 && (
          <div className="min-w-0 border-t border-line pt-[var(--space-1)]">
            <h3 className="font-bold">Fehlt noch</h3>
            {request.mode === "inputs" && (
              <p>Bedarf für eine Einheit Zielausstoß pro Minute.</p>
            )}
            <ul className="grid gap-[var(--space-1)]">
              {Object.entries(result.missingMaterials).map(([id, rate]) => (
                <li
                  key={id}
                  className="flex flex-wrap items-center gap-[var(--space-1)] wrap-anywhere"
                >
                  <ItemIcon id={id} name={itemName(id)} />
                  <span>
                    {itemName(id)} · {rateLabel(id, rate)}
                  </span>
                  {sourceItems.has(id) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Quelle für ${itemName(id)} hinzufügen`}
                      onClick={() => onAddSource(id)}
                      disabled={sourceLimitReached}
                    >
                      Quelle hinzufügen
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        <StatGrid columns={2}>
          <StatItem
            label="Maschinen"
            value={formatNumber(totals.machineCount)}
            variant="label"
          />
          <StatItem
            label="Strombedarf"
            value={powerLabel(result.powerMw)}
            variant="label"
          />
          <StatItem
            label="Power-Shards"
            value={formatNumber(result.powerShards)}
            variant="label"
          />
          <StatItem
            label="Somersloops"
            value={formatNumber(result.somersloops)}
            variant="label"
          />
        </StatGrid>
        <div className="grid gap-[var(--space-2)] lg:grid-cols-2">
          {rates.map(
            ([title, values]) =>
              Object.keys(values).length > 0 && (
                <div
                  key={title}
                  className="min-w-0 border-t border-line pt-[var(--space-1)]"
                >
                  <h3 className="font-bold">{title}</h3>
                  <RateList rates={values} />
                </div>
              ),
          )}
        </div>
        {(missing.size > 0 ||
          result.missingInputs.length > 0 ||
          result.bottlenecks.length > 0) && (
          <div className="grid gap-[var(--space-1)] border-t border-line pt-[var(--space-1)]">
            <h3 className="font-bold">Engpässe und fehlende Freischaltungen</h3>
            {missing.size > 0 && (
              <div>
                <p>Gesperrt:</p>
                <ul className="flex flex-wrap gap-[var(--space-1)]">
                  {[...missing].map(([name, id]) => (
                    <li
                      key={name}
                      className="flex min-w-0 items-center gap-[var(--space-1)] wrap-anywhere"
                    >
                      {id && (
                        <ItemIcon
                          id={id}
                          name={gameData.items[id] ? itemName(id) : name}
                        />
                      )}
                      <span className="min-w-0">{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.missingInputs.length > 0 && (
              <div>
                <p>Fehlende Inputs:</p>
                <ul className="flex flex-wrap gap-[var(--space-1)]">
                  {result.missingInputs.map((id) => (
                    <li
                      key={id}
                      className="flex items-center gap-[var(--space-1)] wrap-anywhere"
                    >
                      <ItemIcon id={id} name={itemName(id)} />
                      <span className="min-w-0">{itemName(id)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="grid gap-[var(--space-1)]">
              {result.bottlenecks.map((issue) => (
                <li
                  className="flex items-center gap-[var(--space-1)] wrap-anywhere"
                  key={`${issue.stageId}-${issue.itemId}-${issue.direction}-${issue.sourceIndex ?? "auto"}`}
                >
                  <ItemIcon id={issue.itemId} name={itemName(issue.itemId)} />
                  <span className="min-w-0">
                    {itemName(issue.itemId)} ·{" "}
                    {issue.sourceIndex !== undefined &&
                      `Quelle ${issue.sourceIndex + 1} · `}
                    {issue.direction === "input" ? "Eingang" : "Ausgang"} ·{" "}
                    {issue.kind === "belt" ? "Band" : "Rohr"} Mk.{issue.tier} ·{" "}
                    {rateLabel(issue.itemId, issue.requiredPerMinute)} benötigt,{" "}
                    {rateLabel(issue.itemId, issue.capacityPerMinute)} verfügbar
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>
      <WhatIf request={request} result={result} />
      <Panel className="grid gap-[var(--space-2)] p-[var(--space-2)]">
        <PanelTitle>Produktionskette</PanelTitle>
        <Tabs defaultValue="flow" className="min-w-0">
          <TabsList
            aria-label="Ansicht der Produktionskette"
            className="max-w-[var(--dialog-width-md)] flex-nowrap"
          >
            <TabsTrigger value="flow">Ablauf</TabsTrigger>
            <TabsTrigger value="list">Liste</TabsTrigger>
          </TabsList>
          <TabsContent value="flow" className="mt-[var(--space-2)]">
            <FlowDiagram
              request={request}
              result={result}
              settings={stages}
              onChange={onChange}
              formId={formId}
            />
          </TabsContent>
          <TabsContent value="list" className="mt-[var(--space-2)]">
            {result.stages.length === 0 ? (
              <p>Keine laufenden Produktionsstufen.</p>
            ) : (
              <ol className="grid gap-[var(--space-2)] xl:grid-cols-2">
                {productionOrder(result.stages).map((stage) => {
                  const id =
                    stage.kind === "recipe" ? stage.recipeId : stage.itemId;
                  return (
                    <li key={stageId(stage)} className="min-w-0">
                      <StageCard
                        stage={stage}
                        settings={stages[id]}
                        formId={formId}
                        onChange={(settings) => onChange(id, settings)}
                      />
                    </li>
                  );
                })}
              </ol>
            )}
          </TabsContent>
        </Tabs>
      </Panel>
    </div>
  );
}
