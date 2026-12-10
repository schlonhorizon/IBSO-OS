import {
  calculatePlan,
  type ExtractionSource,
  maxPlanItems,
  maxPlanSources,
  type PlanInput,
  type Progress,
  planInputSchema,
  toPlanRequest,
} from "@ibso/shared/planer";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState } from "react";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Panel,
  PanelTitle,
} from "../../ui";
import {
  fetchWerkRecipe,
  messageFor,
  plansKey,
  putWerkPlan,
  RequestError,
  type SavedPlan,
  savePlan,
  updatePlan,
} from "./api";
import {
  choiceOptions,
  itemName,
  plannerItems,
  recipeName,
  recipeOptions,
} from "./catalog";
import { ChoiceField, NumberField } from "./fields";
import { ItemField, ItemIcon } from "./items";
import { PlanNameDialog, type PlanToSave } from "./plans-panel";
import { RecipeDetails } from "./recipe-details";
import { ResultPanel } from "./result-panel";
import { newSource, SourceFields } from "./source-fields";
import type { WerkContext, WerkSaveResult } from "./werk-context";
import { useWerke, WerkFields } from "./werk-fields";
import { buildWerkPlanInput } from "./werk-transfer";

const initialInput: PlanInput = {
  version: 2,
  mode: "targets",
  targets: [{ itemId: "", perMinute: 0 }],
  recipeChoices: {},
  modifiers: { stages: {} },
  sources: [],
  existingInputs: [],
};
const modes = [
  { value: "targets", label: "Zielmengen planen" },
  { value: "inputs", label: "Ausstoß aus Inputs berechnen" },
];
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
  optional = false,
}: {
  rows: Rate[];
  onChange: (rows: Rate[]) => void;
  label: string;
  optional?: boolean;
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
            {(optional || rows.length > 1) && (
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
  unlocked,
  choices,
  onChange,
}: {
  options: ReadonlyMap<string, string[]>;
  unlocked: boolean;
  choices: PlanInput["recipeChoices"];
  onChange: (id: string, value: string) => void;
}) {
  const [item, setItem] = useState("");
  const available = options.get(item);
  const selected = available ? (choices[item] ?? "auto") : "auto";
  return (
    <Collapsible>
      <CollapsibleTrigger variant="bar" className="font-bold">
        Rezeptwahl
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-[var(--space-2)] grid gap-[var(--space-2)]">
        <p>
          Der Rechner wählt Rezepte automatisch. Hier kannst du für einen
          Gegenstand ein bestimmtes Rezept erzwingen, etwa ein Alternativrezept
          mit anderen Nebenprodukten. Zur Auswahl stehen nur Gegenstände mit
          mindestens zwei freigeschalteten Rezepten.
        </p>
        {options.size ? (
          <div className="grid gap-[var(--space-1)] sm:grid-cols-2">
            <ItemField
              label="Gegenstand mit mehreren Rezepten"
              value={options.has(item) ? item : ""}
              options={[...options.keys()]}
              onChange={setItem}
            />
            {available && (
              <ChoiceField
                label="Rezept"
                value={selected}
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
        ) : unlocked ? (
          <p role="status">
            Derzeit gibt es keinen Gegenstand mit mehreren freigeschalteten
            Rezepten. Schalte im Reiter Fortschritt weitere Rezepte frei, dann
            erscheint hier eine Auswahl.
          </p>
        ) : (
          <p role="status">
            Es sind noch keine Rezepte freigeschaltet. Schalte Maschinen und
            Rezepte im Reiter Fortschritt frei.
          </p>
        )}
        {available && selected === "auto" && (
          <p className="text-fg-dim">
            Automatisch: Der Rechner entscheidet selbst, welches Rezept er für{" "}
            {itemName(item)} nutzt.
          </p>
        )}
        {available && (
          <div className="grid gap-[var(--space-1)] border-t border-line pt-[var(--space-1)]">
            <h3 className="font-bold">Rezepte für {itemName(item)}</h3>
            <ul className="grid gap-[var(--space-2)]">
              {available.map((id) => (
                <li key={id} className="grid gap-[var(--space-1)]">
                  <span className="font-bold">{recipeName(id)}</span>
                  <RecipeDetails recipeId={id} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {Object.keys(choices).length > 0 && (
          <ul className="grid gap-[var(--space-2)]">
            {Object.entries(choices).map(([id, recipe]) => (
              <li className="grid gap-[var(--space-1)]" key={id}>
                <div className="flex flex-wrap items-center justify-between gap-[var(--space-1)] wrap-anywhere">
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
                </div>
                <RecipeDetails recipeId={recipe} />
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
        Transportlimits
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-[var(--space-2)] grid gap-[var(--space-1)] sm:grid-cols-2">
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
  werkContext,
  onWerkSaved,
}: {
  liveProgress: Progress;
  opened?: SavedPlan;
  onSaved: (plan: SavedPlan) => void;
  /** Gesetzt, wenn der Planer für ein Werk plant (`/planer?werk=<id>`). */
  werkContext?: WerkContext;
  onWerkSaved?: (result: WerkSaveResult) => void;
}) {
  const client = useQueryClient();
  /** Plan, der im Werk-Kontext schon gespeichert wurde, auch wenn die Übertragung scheiterte. */
  const savedInWerk = useRef<SavedPlan | undefined>(undefined);
  const formId = useId();
  const sourcesTitleId = useId();
  const inputsTitleId = useId();
  const werkTitleId = useId();
  const werke = useWerke();
  const [draft, setDraft] = useState(opened?.input ?? initialInput);
  const [sourceKeys, setSourceKeys] = useState(() =>
    draft.sources.map(() => crypto.randomUUID()),
  );
  const [submitted, setSubmitted] = useState<PlanInput | undefined>(
    opened?.input,
  );
  const [useSnapshot, setUseSnapshot] = useState(Boolean(opened));
  const [error, setError] = useState("");
  const progress = useSnapshot && opened ? opened.progress : liveProgress;
  const options = useMemo(() => recipeOptions(progress), [progress]);
  const selectable = useMemo(() => choiceOptions(options), [options]);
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

  function appendSource(itemId = "") {
    if (draft.sources.length >= maxPlanSources) return;
    setSourceKeys([...sourceKeys, crypto.randomUUID()]);
    update({
      ...draft,
      legacyExtraction: undefined,
      sources: [...draft.sources, newSource(itemId, progress)],
    });
    if (itemId) document.getElementById(sourcesTitleId)?.focus();
  }

  function changeSource(index: number, row: ExtractionSource) {
    update({
      ...draft,
      sources: draft.sources.map((value, position) =>
        position === index ? row : value,
      ),
    });
  }

  function removeSource(index: number) {
    setSourceKeys(sourceKeys.filter((_, position) => position !== index));
    update({
      ...draft,
      sources: draft.sources.filter((_, position) => position !== index),
    });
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
        first.path[0] === "werkInputs"
          ? "Wähle für jeden Werk-Eingang ein Werk, eines seiner Produkte und eine Menge von 0,001 bis 1.000.000 pro Minute."
          : first.path.includes("perMinute")
            ? "Gib für jeden Gegenstand eine Rate von 0,001 bis 1.000.000 pro Minute ein."
            : first.path[0] === "sources"
              ? "Prüfe für jede Quelle Rohstoff, Quellenart, Reinheit, Takt und Anzahl."
              : draft.existingInputs.some(({ itemId }) => !itemId) ||
                  (draft.mode === "targets" &&
                    draft.targets.some(({ itemId }) => !itemId)) ||
                  (draft.mode === "inputs" && !draft.targetItemId)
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

  /**
   * Speichert den Plan und überträgt ihn ans Werk. Ein angehängter Plan wird
   * geändert statt neu angelegt. Gehört er einem anderen Profil, entsteht eine
   * eigene Kopie, die das Werk dann übernimmt.
   */
  async function saveInWerk(
    name: string,
    { input, sourcePlanId, expectedProgress }: PlanToSave,
  ): Promise<WerkSaveResult> {
    if (!werkContext || !calculation) throw new Error("Bitte erst berechnen.");
    const existing =
      savedInWerk.current ??
      (opened && opened.id === werkContext.planId ? opened : undefined);
    let plan: SavedPlan;
    let copied = false;
    if (existing) {
      try {
        plan = await updatePlan(existing.id, name, input, expectedProgress);
      } catch (error) {
        if (
          !(
            error instanceof RequestError &&
            (error.status === 403 || error.status === 404)
          )
        )
          throw error;
        // 403: Plan eines anderen Profils, 404: inzwischen gelöscht.
        const gone = error.status === 404;
        plan = await savePlan(
          name,
          input,
          gone ? undefined : sourcePlanId,
          expectedProgress,
        );
        copied = !gone;
      }
    } else {
      plan = await savePlan(name, input, sourcePlanId, expectedProgress);
    }
    savedInWerk.current = plan;
    void client.invalidateQueries({ queryKey: plansKey });
    try {
      const recipe = await fetchWerkRecipe(werkContext.id);
      const saved = await putWerkPlan(
        werkContext.id,
        buildWerkPlanInput({
          planId: plan.id,
          title: plan.name,
          input: calculation.usedInput,
          result: calculation.result,
          generationMw: recipe.power.generationMw,
        }),
      );
      return { plan, warnings: saved.warnings, copied };
    } catch (error) {
      throw new Error(
        `Der Plan „${plan.name}“ ist gespeichert, konnte aber nicht ans Werk übertragen werden: ${messageFor(error)}`,
      );
    }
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
        {werkContext &&
          calculation &&
          calculation.result.status !== "complete" && (
            <p className="text-sm text-fg-dim" role="status">
              Der Plan ist nicht vollständig. Das Werk übernimmt nur, was der
              Planer berechnet hat.
            </p>
          )}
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
              if (mode === draft.mode) return;
              const {
                version,
                modifiers,
                recipeChoices,
                sources,
                existingInputs,
                werkInputs,
                legacyExtraction,
              } = draft;
              const common = {
                version,
                modifiers,
                recipeChoices,
                sources,
                existingInputs,
                werkInputs,
                legacyExtraction,
              };
              update(
                mode === "targets"
                  ? { ...common, mode, targets: [{ itemId: "", perMinute: 0 }] }
                  : { ...common, mode: "inputs", targetItemId: "" },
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
            <ItemField
              label="Zielprodukt"
              value={draft.targetItemId}
              options={plannerItems}
              onChange={(targetItemId) => update({ ...draft, targetItemId })}
            />
          )}
          <SourceFields
            titleId={sourcesTitleId}
            rows={draft.sources}
            keys={sourceKeys}
            progress={progress}
            legacy={draft.mode === "targets" && Boolean(draft.legacyExtraction)}
            onManual={() => update({ ...draft, legacyExtraction: undefined })}
            onChange={changeSource}
            onRemove={removeSource}
            onAdd={() => appendSource()}
          />
          <section
            aria-labelledby={inputsTitleId}
            className="grid gap-[var(--space-1)]"
          >
            <h3 id={inputsTitleId} className="font-bold">
              Vorhandene Inputs
            </h3>
            <RateRows
              label="Input"
              rows={draft.existingInputs}
              optional
              onChange={(existingInputs) =>
                update({ ...draft, existingInputs })
              }
            />
          </section>
          <WerkFields
            titleId={werkTitleId}
            rows={draft.werkInputs ?? []}
            excludeWerkId={werkContext?.id}
            onChange={(werkInputs) => update({ ...draft, werkInputs })}
          />
          <RecipeChoices
            options={selectable}
            unlocked={options.size > 0}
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
          {calculation && !dirty && werkContext && (
            <PlanNameDialog
              label="Im Werk speichern"
              description={`Der Plan wird für die Gruppe gespeichert und an das Werk „${werkContext.name}“ übertragen. Das Werk übernimmt Stufen, Eingänge, Ausgänge und Strom.`}
              initialName={(
                opened?.name ?? `Planung ${werkContext.name}`
              ).slice(0, 100)}
              prepare={() => ({
                input: calculation.usedInput,
                sourcePlanId: useSnapshot ? opened?.id : undefined,
                expectedProgress: calculation.request.progress,
              })}
              persist={saveInWerk}
              onSaved={(result) => onWerkSaved?.(result)}
            />
          )}
          {calculation && !dirty && !werkContext && (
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
          werkSupplies={(calculation.usedInput.werkInputs ?? []).map((row) => ({
            ...row,
            werkName:
              werke.data?.find(({ id }) => id === row.werkId)?.name ??
              `Werk ${row.werkId}`,
          }))}
          onAddSource={appendSource}
          sourceLimitReached={draft.sources.length >= maxPlanSources}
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
