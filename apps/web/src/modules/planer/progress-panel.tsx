import { gameData } from "@ibso/shared/gamedata";
import { type ProgressCategory, progressCatalog } from "@ibso/shared/planer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Square } from "lucide-react";
import { useId, useState } from "react";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Field,
  Input,
  Panel,
  PanelTitle,
} from "../../ui";
import {
  type GroupProgress,
  messageFor,
  progressKey,
  updateProgress,
} from "./api";
import { normalizedSearch, progressName, researchTreeNames } from "./catalog";
import { ChoiceField } from "./fields";
import { PlannerSaveUpload } from "./save-upload-panel";

const categories = [
  ["hub", "HUB-Meilensteine"],
  ["mam", "MAM-Forschung"],
  ["alternate", "Alternativrezepte"],
] as const;
const phaseOptions = [
  { value: "none", label: "Keine Phase abgeschlossen" },
  ...progressCatalog.phase.map((id) => ({
    value: id,
    label: progressName("phase", id),
  })),
];

function entryDetail(category: ProgressCategory, id: string) {
  const schematic = gameData.schematics[id];
  if (category === "hub")
    return schematic.tier ? `Stufe ${schematic.tier}` : "Einführung";
  if (category !== "mam" || !schematic.researchTree) return "";
  return researchTreeNames[schematic.researchTree] ?? "";
}

export function ProgressPanel({ progress }: { progress: GroupProgress }) {
  const { entries, lastUpload } = progress;
  const [search, setSearch] = useState("");
  const searchId = useId();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: updateProgress,
    onSuccess: ({ entry }) => {
      client.setQueryData<GroupProgress>(
        progressKey,
        (previous) =>
          previous && {
            ...previous,
            entries: [
              ...previous.entries.filter(
                (row) =>
                  row.category !== entry.category ||
                  (entry.category !== "phase" && row.gameId !== entry.gameId),
              ),
              entry,
            ],
          },
      );
      return client.invalidateQueries({ queryKey: progressKey });
    },
  });
  const phaseId = entries.find((entry) => entry.category === "phase")?.gameId;
  const phase = phaseId ? gameData.phases[phaseId] : undefined;
  const tiers = [
    1,
    2,
    ...Object.values(gameData.phases)
      .filter((entry) => entry.number <= (phase?.number ?? 0))
      .flatMap((entry) => entry.unlocksTiers),
  ];
  const query = normalizedSearch(search.trim());
  const enabled = new Set(
    entries.filter((entry) => entry.enabled).map((entry) => entry.gameId),
  );

  return (
    <div className="grid gap-[var(--space-2)]">
      <PlannerSaveUpload lastUpload={lastUpload} />
      <Panel
        accent="orange"
        className="grid gap-[var(--space-2)] p-[var(--space-2)]"
      >
        <PanelTitle>Weltraumaufzug</PanelTitle>
        <ChoiceField
          label="Letzte abgeschlossene Phase"
          options={phaseOptions}
          value={phaseId ?? "none"}
          disabled={mutation.isPending}
          onChange={(id) =>
            mutation.mutate({
              category: "phase",
              gameId: id === "none" ? null : id,
            })
          }
        />
        <p className="text-sm text-fg-dim">
          Verfügbare HUB-Stufen nach der Einführung: {tiers.join(", ")}. Rezepte
          und Gebäude werden über die einzelnen Meilensteine freigeschaltet.
        </p>
      </Panel>
      <Panel className="grid gap-[var(--space-2)] p-[var(--space-2)]">
        <PanelTitle>Freischaltungen der Gruppe</PanelTitle>
        <Field label="Freischaltungen suchen" htmlFor={searchId}>
          <Input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        {mutation.isError && (
          <p className="text-danger" role="alert">
            {messageFor(mutation.error)}
          </p>
        )}
        {categories.map(([category, title]) => {
          const options = progressCatalog[category];
          const visible = options.filter((id) =>
            normalizedSearch(
              `${progressName(category, id)} ${entryDetail(category, id)}`,
            ).includes(query),
          );
          return (
            <Collapsible
              key={category}
              defaultOpen={category === "hub"}
              open={query ? true : undefined}
            >
              <CollapsibleTrigger variant="bar" className="flex-wrap">
                <span className="min-w-0 flex-1 wrap-anywhere font-bold">
                  {title}
                </span>
                <span className="font-mono text-sm text-fg-dim">
                  {options.filter((id) => enabled.has(id)).length} /{" "}
                  {options.length}
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                {visible.length ? (
                  <ul className="mt-[var(--space-1)] grid min-w-0 gap-[var(--space-1)] md:grid-cols-2 xl:grid-cols-3">
                    {visible.map((id) => {
                      const checked = enabled.has(id);
                      const Icon = checked ? Check : Square;
                      const detail = entryDetail(category, id);
                      return (
                        <li key={id} className="min-w-0">
                          <Button
                            variant={checked ? "primary" : "ghost"}
                            className="h-full w-full justify-start text-left normal-case"
                            aria-pressed={checked}
                            aria-disabled={mutation.isPending}
                            onClick={() => {
                              if (!mutation.isPending)
                                mutation.mutate({
                                  category,
                                  gameId: id,
                                  enabled: !checked,
                                });
                            }}
                          >
                            <Icon size={16} aria-hidden="true" />
                            <span className="min-w-0 wrap-anywhere">
                              {progressName(category, id)}
                              {detail && (
                                <span className="block text-xs font-medium">
                                  {detail}
                                </span>
                              )}
                            </span>
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-[var(--space-1)]">Keine Treffer.</p>
                )}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </Panel>
    </div>
  );
}
