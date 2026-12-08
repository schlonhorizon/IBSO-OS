import {
  calculatePlan,
  maxPlanItems,
  type PlanInput,
  type Progress,
  planInputSchema,
  toPlanRequest,
} from "@ibso/shared/planer";
import { useId, useMemo, useState } from "react";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Panel,
  PanelTitle,
} from "../../ui";
import type { SavedPlan } from "./api";
import { itemName, plannerItems, recipeName, recipeOptions } from "./catalog";
import { ChoiceField, ItemField, NumberField } from "./fields";
import { ItemIcon } from "./item-icon";
import { PlanNameDialog } from "./plans-panel";
import { ResultPanel } from "./result-panel";

const initialInput: PlanInput = {
  mode: "targets",
  targets: [{ itemId: "", perMinute: 0 }],
  recipeChoices: {},
  modifiers: { stages: {}, minerTier: 1, purity: "normal" },
};
const modes = [
  { value: "targets", label: "Zielmengen planen" },
  { value: "inputs", label: "Ausstoß aus Inputs berechnen" },
];
const minerOptions = [1, 2, 3].map((tier) => ({
  value: String(tier),
  label: `Miner Mk.${tier}`,
  iconId: `Build_MinerMk${tier}_C`,
}));
const purityOptions = [
  { value: "impure", label: "Unrein" },
  { value: "normal", label: "Normal" },
  { value: "pure", label: "Rein" },
] as const;
const beltOptions = [
  { value: "none", label: "Ohne Bandlimit" },
  ...[1, 2, 3, 4, 5, 6].map((tier) => ({
    value: String(tier),
    label: `Band Mk.${tier}`,
  })),
];
const pipeOptions = [
  { value: "none", label: "Ohne Rohrlimit" },
  ...[1, 2].map((tier) => ({ value: String(tier), label: `Rohr Mk.${tier}` })),
];
type Rate = { itemId: string; perMinute: number };

function RateRows({
  rows,
  onChange,
  label,
}: {
  rows: Rate[];
  onChange: (rows: Rate[]) => void;
  label: string;
}) {
  const [keys, setKeys] = useState(() => rows.map(() => crypto.randomUUID()));
  return (
    <div className="grid gap-[var(--space-1)]">
      {rows.map((row, index) => {
        const selected = new Set(
          rows
            .filter((_, position) => position !== index)
            .map(({ itemId }) => itemId),
        );
        function update(next: Rate) {
          onChange(
            rows.map((value, position) => (position === index ? next : value)),
          );
        }
        return (
          <div
            className="grid min-w-0 items-end gap-[var(--space-1)] sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
            key={keys[index]}
          >
            <ItemField
              label={`${label} ${index + 1}`}
              value={row.itemId}
              options={plannerItems.filter((id) => !selected.has(id))}
              onChange={(itemId) => update({ ...row, itemId })}
            />
            <NumberField
              label="Menge pro Minute"
              min={0.001}
              max={1_000_000}
              step="any"
              value={row.perMinute || ""}
              onChange={(event) =>
                update({ ...row, perMinute: event.target.valueAsNumber || 0 })
              }
            />
            {rows.length > 1 && (
              <Button
                variant="ghost"
                aria-label={`${label} ${index + 1} entfernen`}
                onClick={() => {
                  setKeys(keys.filter((_, position) => position !== index));
                  onChange(rows.filter((_, position) => position !== index));
                }}
              >
                Entfernen
              </Button>
            )}
          </div>
        );
      })}
      <div>
        <Button
          variant="ghost"
          size="sm"
          disabled={rows.length >= maxPlanItems}
          onClick={() => {
            setKeys([...keys, crypto.randomUUID()]);
            onChange([...rows, { itemId: "", perMinute: 0 }]);
          }}
        >
          {label} hinzufügen
        </Button>
      </div>
    </div>
  );
}

function RecipeChoices({
  options,
  choices,
  onChange,
}: {
  options: ReadonlyMap<string, string[]>;
  choices: PlanInput["recipeChoices"];
  onChange: (id: string, value: string) => void;
}) {
  const [item, setItem] = useState("");
  const available = options.get(item);
  return (
    <Collapsible>
      <CollapsibleTrigger variant="bar" className="font-bold">
        Rezeptwahl
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-[var(--space-2)] grid gap-[var(--space-2)]">
        {options.size ? (
          <div className="grid gap-[var(--space-1)] sm:grid-cols-2">
            <ItemField
              label="Produkt oder Zwischenprodukt"
              value={options.has(item) ? item : ""}
              options={[...options.keys()]}
              onChange={setItem}
            />
            {available && (
              <ChoiceField
                label="Rezept"
                value={choices[item] ?? "auto"}
                options={[
                  { value: "auto", label: "Automatisch" },
                  ...available.map((id) => ({
                    value: id,
                    label: recipeName(id),
                  })),
                ]}
                onChange={(id) => onChange(item, id)}
              />
            )}
          </div>
        ) : (
          <p>Schalte Maschinen und Rezepte im Reiter Fortschritt frei.</p>
        )}
        {Object.keys(choices).length > 0 && (
          <ul className="grid gap-[var(--space-1)]">
            {Object.entries(choices).map(([id, recipe]) => (
              <li
                className="flex flex-wrap items-center justify-between gap-[var(--space-1)] wrap-anywhere"
                key={id}
              >
                <span className="flex items-center gap-[var(--space-1)]">
                  <ItemIcon id={id} name={itemName(id)} />
                  <span>
                    {itemName(id)} · {recipeName(recipe)}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Rezeptwahl für ${itemName(id)} zurücksetzen`}
                  onClick={() => onChange(id, "auto")}
                >
                  Zurücksetzen
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function TransportFields({
  settings,
  onChange,
}: {
  settings: PlanInput["modifiers"];
  onChange: (settings: PlanInput["modifiers"]) => void;
}) {
  return (
    <Collapsible>
      <CollapsibleTrigger variant="bar" className="font-bold">
        Förderung und Transport
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-[var(--space-2)] grid gap-[var(--space-1)] sm:grid-cols-2">
        <ChoiceField
          label="Miner"
          value={String(settings.minerTier)}
          options={minerOptions}
          onChange={(value) =>
            onChange({ ...settings, minerTier: Number(value) })
          }
        />
        <ChoiceField
          label="Reinheit"
          value={settings.purity}
          options={purityOptions}
          onChange={(value) =>
            onChange({
              ...settings,
              purity:
                purityOptions.find((option) => option.value === value)?.value ??
                "normal",
            })
          }
        />
        <ChoiceField
          label="Förderband"
          value={String(settings.beltTier ?? "none")}
          options={beltOptions}
          onChange={(value) =>
            onChange({
              ...settings,
              beltTier: value === "none" ? undefined : Number(value),
            })
          }
        />
        <ChoiceField
          label="Rohrleitung"
          value={String(settings.pipeTier ?? "none")}
          options={pipeOptions}
          onChange={(value) =>
            onChange({
              ...settings,
              pipeTier: value === "none" ? undefined : Number(value),
            })
          }
        />
      </CollapsibleContent>
    </Collapsible>
  );
}

function calculate(
  input: PlanInput,
  progress: Progress,
  options: ReturnType<typeof recipeOptions>,
) {
  const recipeChoices = Object.fromEntries(
    Object.entries(input.recipeChoices).filter(([id, recipe]) =>
      options.get(id)?.includes(recipe),
    ),
  );
  const usedInput = { ...input, recipeChoices };
  const request = toPlanRequest(usedInput, progress);
  return { request, usedInput, result: calculatePlan(request) };
}

const invalidModifiers =
  "Takt, Power-Shards oder Somersloops passen nicht zur jeweiligen Anlage.";

export function Calculator({
  liveProgress,
  opened,
  onSaved,
}: {
  liveProgress: Progress;
  opened?: SavedPlan;
  onSaved: (plan: SavedPlan) => void;
}) {
  const formId = useId();
  const [draft, setDraft] = useState(opened?.input ?? initialInput);
  const [submitted, setSubmitted] = useState<PlanInput | undefined>(
    opened?.input,
  );
  const [useSnapshot, setUseSnapshot] = useState(Boolean(opened));
  const [error, setError] = useState("");
  const progress = useSnapshot && opened ? opened.progress : liveProgress;
  const options = useMemo(() => recipeOptions(progress), [progress]);
  const calculation = useMemo(() => {
    if (!submitted) return undefined;
    try {
      return calculate(submitted, progress, options);
    } catch (issue) {
      if (!(issue instanceof RangeError)) throw issue;
      return undefined;
    }
  }, [submitted, progress, options]);

  function update(input: PlanInput) {
    setDraft(input);
    setError("");
  }

  function submit() {
    const input = {
      ...draft,
      recipeChoices: Object.fromEntries(
        Object.entries(draft.recipeChoices).filter(([id, recipe]) =>
          options.get(id)?.includes(recipe),
        ),
      ),
    };
    const parsed = planInputSchema.safeParse(input);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setError(
        first.path.includes("perMinute")
          ? "Gib für jeden Gegenstand eine Rate von 0,001 bis 1.000.000 pro Minute ein."
          : (draft.mode === "targets" &&
                draft.targets.some(({ itemId }) => !itemId)) ||
              (draft.mode === "inputs" &&
                (!draft.targetItemId ||
                  draft.inputs.some(({ itemId }) => !itemId)))
            ? "Wähle für jede Zeile einen Gegenstand."
            : "Prüfe die Ziele, Inputs und Maschineneinstellungen.",
      );
      return;
    }
    try {
      calculate(parsed.data, progress, options);
    } catch (issue) {
      if (!(issue instanceof RangeError)) throw issue;
      setError(invalidModifiers);
      return;
    }
    setDraft(parsed.data);
    setSubmitted(parsed.data);
    setError("");
  }

  const dirty = Boolean(submitted && draft !== submitted);
  const choices = Object.fromEntries(
    Object.entries(draft.recipeChoices).filter(([id, recipe]) =>
      options.get(id)?.includes(recipe),
    ),
  );

  return (
    <div className="grid gap-[var(--space-2)]">
      <Panel
        accent="orange"
        className="grid gap-[var(--space-2)] p-[var(--space-2)]"
      >
        <PanelTitle>{opened ? opened.name : "Produktionsauftrag"}</PanelTitle>
        {useSnapshot && (
          <div className="flex flex-wrap items-center gap-[var(--space-1)] text-sm text-fg-dim">
            <p>Rechnet mit dem Fortschritt beim Speichern.</p>
            <Button size="sm" onClick={() => setUseSnapshot(false)}>
              Aktuellen Fortschritt verwenden
            </Button>
          </div>
        )}
        <form
          id={formId}
          className="grid gap-[var(--space-2)]"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <ChoiceField
            label="Berechnungsart"
            value={draft.mode}
            options={modes}
            onChange={(mode) => {
              const { modifiers, recipeChoices } = draft;
              const rows = [{ itemId: "", perMinute: 0 }];
              update(
                mode === "targets"
                  ? { mode, targets: rows, modifiers, recipeChoices }
                  : {
                      mode: "inputs",
                      targetItemId: "",
                      inputs: rows,
                      modifiers,
                      recipeChoices,
                    },
              );
            }}
          />
          {draft.mode === "targets" ? (
            <RateRows
              key="targets"
              label="Ziel"
              rows={draft.targets}
              onChange={(targets) => update({ ...draft, targets })}
            />
          ) : (
            <>
              <ItemField
                label="Zielprodukt"
                value={draft.targetItemId}
                options={plannerItems}
                onChange={(targetItemId) => update({ ...draft, targetItemId })}
              />
              <RateRows
                key="inputs"
                label="Input"
                rows={draft.inputs}
                onChange={(inputs) => update({ ...draft, inputs })}
              />
            </>
          )}
          <RecipeChoices
            options={options}
            choices={choices}
            onChange={(id, value) => {
              const recipeChoices = { ...choices };
              if (value === "auto") delete recipeChoices[id];
              else recipeChoices[id] = value;
              update({ ...draft, recipeChoices });
            }}
          />
          <TransportFields
            settings={draft.modifiers}
            onChange={(modifiers) => update({ ...draft, modifiers })}
          />
          {Object.keys(draft.modifiers.stages).length > 0 && (
            <div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  update({
                    ...draft,
                    modifiers: { ...draft.modifiers, stages: {} },
                  })
                }
              >
                Maschineneinstellungen zurücksetzen
              </Button>
            </div>
          )}
        </form>
        <div className="flex flex-wrap items-center gap-[var(--space-1)]">
          <Button variant="primary" type="submit" form={formId}>
            Berechnen
          </Button>
          {calculation && !dirty && (
            <PlanNameDialog
              label="Plan speichern"
              initialName={opened?.name}
              prepare={() => ({
                input: calculation.usedInput,
                sourcePlanId: useSnapshot ? opened?.id : undefined,
                expectedProgress: calculation.request.progress,
              })}
              onSaved={onSaved}
            />
          )}
        </div>
        {dirty && (
          <p className="text-sm text-fg-dim" role="status">
            Berechne den Plan erneut, um die Änderungen zu übernehmen.
          </p>
        )}
        {(error || (submitted && !calculation)) && (
          <p className="text-danger" role="alert">
            {error || invalidModifiers}
          </p>
        )}
      </Panel>
      {calculation && (
        <ResultPanel
          request={calculation.request}
          result={calculation.result}
          formId={formId}
          stages={draft.modifiers.stages}
          onChange={(id, settings) =>
            update({
              ...draft,
              modifiers: {
                ...draft.modifiers,
                stages: { ...draft.modifiers.stages, [id]: settings },
              },
            })
          }
        />
      )}
    </div>
  );
}
