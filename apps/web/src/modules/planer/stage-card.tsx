import { gameData } from "@ibso/shared/gamedata";
import type {
  MachineModifiers,
  ProductionStage,
  Rates,
} from "@ibso/shared/planer";
import {
  Button,
  Card,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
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

export function powerLabel(power: { min: number; max: number }) {
  const min = formatNumber(power.min);
  const max = formatNumber(power.max);
  return min === max ? `${min} MW` : `${min}–${max} MW`;
}

export function stageTitle(stage: ProductionStage) {
  return stage.kind === "recipe"
    ? recipeName(stage.recipeId)
    : stage.sourceIndex === undefined
      ? `Förderung · ${itemName(stage.itemId)}`
      : `Quelle ${stage.sourceIndex + 1} · ${itemName(stage.itemId)}`;
}

export function RateList({ rates }: { rates: Rates }) {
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

export function StageCard({
  stage,
  settings,
  onChange,
  formId,
  showTitle = true,
}: {
  stage: ProductionStage;
  settings?: MachineModifiers;
  onChange: (settings: MachineModifiers) => void;
  formId: string;
  showTitle?: boolean;
}) {
  const machine = gameData.machines[stage.machineId];
  return (
    <Card className="grid content-start gap-[var(--space-2)] p-[var(--space-2)]">
      <div className="flex items-center gap-[var(--space-1)]">
        <ItemIcon
          id={stage.machineId}
          name={buildingName(stage.machineId)}
          size="medium"
        />
        <div className="min-w-0">
          {showTitle && <CardTitle>{stageTitle(stage)}</CardTitle>}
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
      {(stage.kind === "recipe" || stage.sourceIndex === undefined) &&
        (machine.minClock !== machine.maxClock ||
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
