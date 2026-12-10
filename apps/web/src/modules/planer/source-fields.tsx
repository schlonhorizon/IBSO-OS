import { gameData } from "@ibso/shared/gamedata";
import {
  type ExtractionSource,
  maxPlanSources,
  type Progress,
  type ResourcePurity,
} from "@ibso/shared/planer";
import { Button } from "../../ui";
import { buildingName } from "./catalog";
import { ChoiceField, NumberField } from "./fields";
import { ItemField } from "./items";

const extractors = Object.entries(gameData.extraction);
const sourceItems = [
  ...new Set(extractors.flatMap(([, extractor]) => extractor.resources)),
];
const purities: { value: ResourcePurity; label: string }[] = [
  { value: "impure", label: "Unrein" },
  { value: "normal", label: "Normal" },
  { value: "pure", label: "Rein" },
];

export function newSource(
  itemId: string,
  progress: Progress,
): ExtractionSource {
  const options = extractors.filter(([, extractor]) =>
    extractor.resources.includes(itemId),
  );
  const unlocked = options.filter(
    ([id, extractor]) =>
      progress.buildingIds.includes(id) &&
      progress.buildingIds.includes(extractor.clockFrom ?? id),
  );
  const available = unlocked.length ? unlocked : options;
  const preferred =
    available.find(([, extractor]) => extractor.kind !== "wellExtractor") ??
    available[0];
  return {
    itemId,
    extractorId: preferred?.[0] ?? "",
    purity: "normal",
    clock: 1,
    count: 1,
  };
}

function SourceRow({
  row,
  index,
  progress,
  onChange,
  onRemove,
}: {
  row: ExtractionSource;
  index: number;
  progress: Progress;
  onChange: (row: ExtractionSource) => void;
  onRemove: () => void;
}) {
  const extractor = gameData.extraction[row.extractorId];
  const machine = gameData.machines[extractor?.clockFrom ?? row.extractorId];
  const options = extractors
    .filter(([, entry]) => entry.resources.includes(row.itemId))
    .map(([id]) => ({ value: id, label: buildingName(id), iconId: id }));
  const purityOptions = purities.filter(
    ({ value }) => extractor?.ratesPerMinute[value] !== undefined,
  );
  return (
    <li className="grid min-w-0 items-end gap-[var(--space-1)] border-t border-line pt-[var(--space-1)] sm:grid-cols-2 lg:grid-cols-3">
      <ItemField
        label={`Rohstoff für Quelle ${index + 1}`}
        value={row.itemId}
        options={sourceItems}
        onChange={(itemId) =>
          onChange({ ...newSource(itemId, progress), count: row.count })
        }
      />
      {extractor && machine && (
        <>
          <ChoiceField
            label="Quellenart"
            value={row.extractorId}
            options={options}
            onChange={(extractorId) =>
              onChange({
                ...row,
                extractorId,
                purity: "normal",
                clock: 1,
                satellitesPerWell: undefined,
              })
            }
          />
          {purityOptions.length > 1 && (
            <ChoiceField
              label="Reinheit"
              value={row.purity}
              options={purityOptions}
              onChange={(value) => {
                const selected = purityOptions.find(
                  (option) => option.value === value,
                );
                if (selected) onChange({ ...row, purity: selected.value });
              }}
            />
          )}
          <NumberField
            label="Takt der Quelle (%)"
            min={machine.minClock * 100}
            max={machine.maxClock * 100}
            step="any"
            value={row.clock ? Math.round(row.clock * 10_000) / 100 : ""}
            onChange={(event) =>
              onChange({
                ...row,
                clock: (event.target.valueAsNumber || 0) / 100,
              })
            }
          />
          <NumberField
            label={
              extractor.kind === "wellExtractor"
                ? "Anzahl Druckerzeuger"
                : "Anzahl Quellen"
            }
            min={1}
            step={1}
            value={row.count || ""}
            onChange={(event) =>
              onChange({ ...row, count: event.target.valueAsNumber || 0 })
            }
          />
          {extractor.kind === "wellExtractor" && (
            <NumberField
              label="Satelliten je Druckerzeuger"
              min={1}
              step={1}
              value={(row.satellitesPerWell ?? 4) || ""}
              onChange={(event) =>
                onChange({
                  ...row,
                  satellitesPerWell: event.target.valueAsNumber || 0,
                })
              }
            />
          )}
        </>
      )}
      <div>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Quelle ${index + 1} entfernen`}
          onClick={onRemove}
        >
          Entfernen
        </Button>
      </div>
    </li>
  );
}

export function SourceFields({
  titleId,
  rows,
  keys,
  progress,
  legacy,
  onManual,
  onChange,
  onRemove,
  onAdd,
}: {
  titleId: string;
  rows: ExtractionSource[];
  keys: string[];
  progress: Progress;
  legacy: boolean;
  onManual: () => void;
  onChange: (index: number, row: ExtractionSource) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}) {
  return (
    <section aria-labelledby={titleId} className="grid gap-[var(--space-1)]">
      <h3 id={titleId} tabIndex={-1} className="font-bold">
        Quellen
      </h3>
      {legacy && (
        <div className="flex flex-wrap items-center gap-[var(--space-1)]">
          <p>Dieser gespeicherte Plan verwendet automatische Förderung.</p>
          <Button size="sm" variant="ghost" onClick={onManual}>
            Quellen manuell festlegen
          </Button>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="grid gap-[var(--space-1)]">
          {rows.map((row, index) => (
            <SourceRow
              key={keys[index]}
              row={row}
              index={index}
              progress={progress}
              onChange={(value) => onChange(index, value)}
              onRemove={() => onRemove(index)}
            />
          ))}
        </ul>
      )}
      <div>
        <Button
          size="sm"
          variant="ghost"
          onClick={onAdd}
          disabled={rows.length >= maxPlanSources}
        >
          Quelle hinzufügen
        </Button>
      </div>
    </section>
  );
}
