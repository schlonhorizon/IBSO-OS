import type { Werk } from "@ibso/shared";
import { maxPlanItems, type PlanWerkInput } from "@ibso/shared/planer";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Button } from "../../ui";
import {
  capacityKey,
  fetchCapacity,
  fetchWerke,
  fetchWerkRecipe,
  werkeKey,
  werkRecipeKey,
} from "./api";
import { itemName } from "./catalog";
import { ChoiceField, NumberField } from "./fields";
import {
  capacityWarning,
  productCapacity,
  werkLabel,
  werkOutputOptions,
  werkRateLabel,
} from "./werk-source";

export function useWerke() {
  return useQuery({
    queryKey: werkeKey,
    queryFn: ({ signal }) => fetchWerke(signal),
  });
}

const emptyRow: PlanWerkInput = { werkId: 0, itemId: "", perMinute: 0 };

function WerkRow({
  row,
  index,
  werke,
  onChange,
  onRemove,
}: {
  row: PlanWerkInput;
  index: number;
  werke: readonly Werk[];
  onChange: (row: PlanWerkInput) => void;
  onRemove: () => void;
}) {
  const hintId = useId();
  const chosen = row.werkId > 0;
  const recipe = useQuery({
    queryKey: werkRecipeKey(row.werkId),
    queryFn: ({ signal }) => fetchWerkRecipe(row.werkId, signal),
    enabled: chosen,
  });
  const capacityQuery = useQuery({
    queryKey: capacityKey,
    queryFn: ({ signal }) => fetchCapacity(signal),
    enabled: chosen,
  });
  const werk = werke.find(({ id }) => id === row.werkId);
  const werkName = werk?.name ?? `Werk ${row.werkId}`;
  const werkOptions = [
    ...werke.map((entry) => ({
      value: String(entry.id),
      label: werkLabel(entry),
    })),
    ...(chosen && !werk
      ? [
          {
            value: String(row.werkId),
            label: `Werk ${row.werkId} (nicht mehr verfügbar)`,
          },
        ]
      : []),
  ];
  const outputs = recipe.data ? werkOutputOptions(recipe.data) : [];
  const output = outputs.find(({ product }) => product === row.itemId);
  const productOptions = [
    ...outputs.map((entry) => ({
      value: entry.product,
      label: entry.byproduct ? `${entry.name} (Nebenprodukt)` : entry.name,
      iconId: entry.product,
    })),
    ...(row.itemId && recipe.data && !output
      ? [
          {
            value: row.itemId,
            label: `${itemName(row.itemId)} (nicht mehr im Rezept)`,
            iconId: row.itemId,
          },
        ]
      : []),
  ];
  const capacity = productCapacity(capacityQuery.data, output);
  const warning = capacityWarning(werkName, capacity, row.perMinute);

  return (
    <li className="grid min-w-0 gap-[var(--space-1)] border-t border-line pt-[var(--space-1)]">
      <div className="grid min-w-0 items-end gap-[var(--space-1)] sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,2fr)_minmax(0,1fr)_auto]">
        <ChoiceField
          label={`Werk ${index + 1}`}
          value={chosen ? String(row.werkId) : ""}
          options={werkOptions}
          placeholder="Werk wählen …"
          onChange={(value) =>
            onChange({ werkId: Number(value), itemId: "", perMinute: 0 })
          }
        />
        <ChoiceField
          label={`Produkt von Werk ${index + 1}`}
          value={row.itemId}
          options={productOptions}
          placeholder="Produkt wählen …"
          disabled={!chosen || !recipe.data}
          onChange={(itemId) => onChange({ ...row, itemId })}
        />
        <NumberField
          label="Menge pro Minute"
          min={0.001}
          max={1_000_000}
          step="any"
          aria-describedby={hintId}
          value={row.perMinute || ""}
          onChange={(event) =>
            onChange({ ...row, perMinute: event.target.valueAsNumber || 0 })
          }
        />
        <Button
          variant="ghost"
          aria-label={`Werk-Eingang ${index + 1} entfernen`}
          onClick={onRemove}
        >
          Entfernen
        </Button>
      </div>
      <div id={hintId} className="grid gap-[var(--space-1)] text-sm">
        {chosen && recipe.isPending && (
          <p className="text-fg-dim">Rezept des Werks wird geladen …</p>
        )}
        {chosen && recipe.isError && (
          <p className="text-danger" role="alert">
            Das Rezept des Werks konnte nicht geladen werden.
          </p>
        )}
        {recipe.data && outputs.length === 0 && (
          <p className="text-fg-dim">
            Dieses Werk hat noch keine Ausgänge im Rezept.
          </p>
        )}
        {capacity && (
          <p className="text-fg-dim">
            Freie Kapazität für {capacity.name}:{" "}
            {werkRateLabel(Math.max(0, capacity.free), capacity.unit)} von{" "}
            {werkRateLabel(capacity.produced, capacity.unit)}
          </p>
        )}
        {output && capacityQuery.isError && (
          <p className="text-danger" role="alert">
            Die freie Kapazität konnte nicht geladen werden.
          </p>
        )}
        {warning && (
          <p role="status" className="font-bold text-danger">
            {warning}
          </p>
        )}
      </div>
    </li>
  );
}

/** Eingänge aus bestehenden Werken. Die Kette hinter dem Werk wird nicht aufgelöst. */
export function WerkFields({
  titleId,
  rows,
  onChange,
  excludeWerkId,
}: {
  titleId: string;
  rows: PlanWerkInput[];
  onChange: (rows: PlanWerkInput[]) => void;
  /** Das Werk, für das geplant wird: Es kann sich nicht selbst beliefern. */
  excludeWerkId?: number;
}) {
  const query = useWerke();
  const werke = {
    ...query,
    data: query.data?.filter(({ id }) => id !== excludeWerkId),
  };
  const [keys, setKeys] = useState(() => rows.map(() => crypto.randomUUID()));
  return (
    <section aria-labelledby={titleId} className="grid gap-[var(--space-1)]">
      <h3 id={titleId} className="font-bold">
        Werk-Eingänge
      </h3>
      <p className="text-sm text-fg-dim">
        Produkte aus bestehenden Werken zählen wie ein Rohstoff. Was hinter dem
        Werk liegt, rechnet der Planer nicht auf.
      </p>
      {query.isError && (
        <p className="text-danger" role="alert">
          Die Werke konnten nicht geladen werden.
        </p>
      )}
      {rows.length > 0 && (
        <ul className="grid gap-[var(--space-1)]">
          {rows.map((row, index) => (
            <WerkRow
              key={keys[index]}
              row={row}
              index={index}
              werke={werke.data ?? []}
              onChange={(next) =>
                onChange(
                  rows.map((value, position) =>
                    position === index ? next : value,
                  ),
                )
              }
              onRemove={() => {
                setKeys(keys.filter((_, position) => position !== index));
                onChange(rows.filter((_, position) => position !== index));
              }}
            />
          ))}
        </ul>
      )}
      <div>
        <Button
          variant="ghost"
          size="sm"
          disabled={rows.length >= maxPlanItems || werke.data?.length === 0}
          onClick={() => {
            setKeys([...keys, crypto.randomUUID()]);
            onChange([...rows, emptyRow]);
          }}
        >
          Werk-Eingang hinzufügen
        </Button>
        {werke.data?.length === 0 && (
          <p className="mt-[var(--space-1)] text-sm text-fg-dim" role="status">
            Es sind noch keine Werke eingetragen.
          </p>
        )}
      </div>
    </section>
  );
}
