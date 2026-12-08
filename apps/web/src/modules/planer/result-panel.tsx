import { gameData } from "@ibso/shared/gamedata";
import {
  type MachineModifiers,
  type PlanRequest,
  type PlanResult,
  type ProductionStage,
  planTotals,
  type Rates,
} from "@ibso/shared/planer";
import { useState } from "react";
import {
  Button,
  Card,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Panel,
  PanelTitle,
  StatGrid,
  StatItem,
} from "../../ui";
import {
  buildingName,
  formatNumber,
  itemName,
  rateLabel,
  recipeName,
} from "./catalog";
import { NumberField } from "./fields";
import { ItemIcon } from "./item-icon";
import { findSuggestions } from "./suggestions";

export function powerLabel(power: { min: number; max: number }) {
  const min = formatNumber(power.min);
  const max = formatNumber(power.max);
  return min === max ? `${min} MW` : `${min}–${max} MW`;
}

export const statusLabels = {
  complete: "Vollständig",
  partial: "Unvollständig",
  unbounded: "Ohne berechenbare Obergrenze",
};

function RateList({ rates }: { rates: Rates }) {
  return (
    <dl className="grid gap-[var(--space-1)]">
      {Object.entries(rates).map(([id, rate]) => (
        <div
          key={id}
          className="flex flex-wrap justify-between gap-x-[var(--space-2)] wrap-anywhere"
        >
          <dt className="flex items-center gap-[var(--space-1)]">
            <ItemIcon id={id} name={itemName(id)} />
            <span className="min-w-0">{itemName(id)}</span>
          </dt>
          <dd className="font-mono tabular-nums">{rateLabel(id, rate)}</dd>
        </div>
      ))}
    </dl>
  );
}

function StageCard({
  stage,
  settings,
  onChange,
  formId,
}: {
  stage: ProductionStage;
  settings?: MachineModifiers;
  onChange: (settings: MachineModifiers) => void;
  formId: string;
}) {
  const machine = gameData.machines[stage.machineId];
  const title =
    stage.kind === "recipe"
      ? recipeName(stage.recipeId)
      : `Förderung · ${itemName(stage.itemId)}`;
  return (
    <Card className="grid content-start gap-[var(--space-2)] p-[var(--space-2)]">
      <div className="flex items-center gap-[var(--space-1)]">
        <ItemIcon
          id={stage.machineId}
          name={buildingName(stage.machineId)}
          size="medium"
        />
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          <p className="text-sm text-fg-dim">
            {formatNumber(stage.machineCount)} × {buildingName(stage.machineId)}{" "}
            · {powerLabel(stage.powerMw)}
          </p>
        </div>
      </div>
      {Object.keys(stage.inputs).length > 0 && (
        <div>
          <h4 className="font-bold">Verbraucht</h4>
          <RateList rates={stage.inputs} />
        </div>
      )}
      <div>
        <h4 className="font-bold">Erzeugt</h4>
        <RateList rates={stage.outputs} />
      </div>
      <ul className="grid gap-[var(--space-1)] text-sm text-fg-dim">
        {stage.runs.map((run) => (
          <li key={run.clock} className="wrap-anywhere">
            {formatNumber(run.count)} × {formatNumber(run.clock * 100)} % Takt
            {run.utilization < 1 &&
              ` · ${formatNumber(run.utilization * 100)} % Laufzeit`}
            {run.powerShardsEach > 0 &&
              ` · ${run.powerShardsEach} Power-Shards je Anlage`}
            {run.somersloopsEach > 0 &&
              ` · ${run.somersloopsEach} Somersloops je Anlage`}
          </li>
        ))}
      </ul>
      {(machine.minClock !== machine.maxClock ||
        machine.somersloopSlots > 0) && (
        <Collapsible>
          <CollapsibleTrigger variant="bar" className="text-sm font-bold">
            Maschineneinstellungen
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-[var(--space-1)] grid gap-[var(--space-1)] sm:grid-cols-2">
            {machine.minClock !== machine.maxClock && (
              <NumberField
                label="Takt (%)"
                min={machine.minClock * 100}
                max={machine.maxClock * 100}
                step="any"
                placeholder="Automatisch"
                value={
                  settings?.clock === undefined
                    ? ""
                    : Math.round(settings.clock * 10_000) / 100
                }
                onChange={(event) =>
                  onChange({
                    ...settings,
                    clock: event.target.value
                      ? event.target.valueAsNumber / 100
                      : undefined,
                  })
                }
              />
            )}
            {machine.powerShardSlots > 0 && (
              <NumberField
                label="Power-Shards je Anlage"
                min={0}
                max={machine.powerShardSlots}
                step={1}
                placeholder="Automatisch"
                value={settings?.powerShards ?? ""}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    powerShards: event.target.value
                      ? event.target.valueAsNumber
                      : undefined,
                  })
                }
              />
            )}
            {machine.somersloopSlots > 0 && (
              <NumberField
                label="Somersloops je Anlage"
                min={0}
                max={machine.somersloopSlots}
                step={1}
                placeholder="0"
                value={settings?.somersloops ?? ""}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    somersloops: event.target.value
                      ? event.target.valueAsNumber
                      : undefined,
                  })
                }
              />
            )}
            <div className="sm:col-span-2">
              <Button size="sm" type="submit" form={formId}>
                Neu berechnen
              </Button>
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </Card>
  );
}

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
}: {
  request: PlanRequest;
  result: PlanResult;
  stages: Readonly<Record<string, MachineModifiers>>;
  onChange: (id: string, settings: MachineModifiers) => void;
  formId: string;
}) {
  const totals = planTotals(result);
  const rates = [
    ["Ausstoß", result.delivered],
    ["Rohstoffe", result.rawMaterials],
    ["Nebenprodukte", result.byproducts],
    ["Überschuss", result.surplus],
    ["Fehlmenge", result.shortfall],
    ["Ungenutzte Inputs", result.unusedInputs],
  ] as const;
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
                  key={`${issue.stageId}-${issue.itemId}-${issue.direction}`}
                >
                  <ItemIcon id={issue.itemId} name={itemName(issue.itemId)} />
                  <span className="min-w-0">
                    {itemName(issue.itemId)} ·{" "}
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
      {result.stages.length > 0 && (
        <Panel className="grid gap-[var(--space-2)] p-[var(--space-2)]">
          <PanelTitle>Produktionskette</PanelTitle>
          <ol className="grid gap-[var(--space-2)] xl:grid-cols-2">
            {productionOrder(result.stages).map((stage) => {
              const id =
                stage.kind === "recipe" ? stage.recipeId : stage.itemId;
              return (
                <li key={id} className="min-w-0">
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
        </Panel>
      )}
    </div>
  );
}
