import {
  defaultBlueprintName,
  formatIbsoId,
  groupOf,
  type Norm,
  type SessionProfile,
  seriesOf,
} from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Plus } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { sessionQueryKey } from "../../../core/auth/gate";
import { useCreateIntent } from "../../../core/create-intent";
import { notifyNormCreated } from "../../../core/norm-created";
import {
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  Panel,
  SegmentedControl,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Textarea,
  useToast,
} from "../../../ui";
import {
  fetchNextNumber,
  normenKeys,
  useAuthorsQuery,
  useCreateNormMutation,
  useGroupsQuery,
  useNormsQuery,
  useSeriesQuery,
} from "../api";
import {
  AuthorSelect,
  type AuthorSelection,
} from "../components/author-select";
import { NormPlate } from "../components/norm-plate";
import {
  copyToClipboard,
  groupFullLabel,
  resolveDefaultAuthorId,
} from "../utils";

type GeneratorMode = "auto" | "part" | "manual";

const MODE_OPTIONS = [
  { value: "auto" as const, label: "Nächste freie Nummer" },
  { value: "part" as const, label: "Neuer Teil (-1, -2 …)" },
  { value: "manual" as const, label: "Wunschnummer" },
];

function GeneratorForm() {
  const [searchParams] = useSearchParams();
  const preSeriesParam = Number.parseInt(searchParams.get("reihe") ?? "", 10);
  const prePartParam = Number.parseInt(searchParams.get("teil_von") ?? "", 10);

  const seriesQuery = useSeriesQuery();
  const normsQuery = useNormsQuery();
  const groupsQuery = useGroupsQuery();
  const authorsQuery = useAuthorsQuery();
  const createMutation = useCreateNormMutation();
  const { toast } = useToast();

  const queryClient = useQueryClient();
  const sessionProfile = queryClient.getQueryData<SessionProfile | null>(
    sessionQueryKey,
  );
  const seriesList = seriesQuery.data ?? [];
  const normsList = normsQuery.data ?? [];
  const groupsList = groupsQuery.data ?? [];
  const authors = authorsQuery.data?.authors ?? [];
  const currentProfileId =
    authorsQuery.data?.currentProfileId ?? sessionProfile?.id ?? null;

  const baseNorms = useMemo(() => {
    const map = new Map<number, string>();
    for (const norm of normsList) {
      if (!map.has(norm.number)) {
        map.set(norm.number, norm.title);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([number, title]) => ({ number, title }));
  }, [normsList]);

  const [mode, setMode] = useState<GeneratorMode>(() =>
    Number.isInteger(prePartParam) && prePartParam > 0 ? "part" : "auto",
  );
  const [selectedSeriesCode, setSelectedSeriesCode] = useState<string>(() =>
    Number.isInteger(preSeriesParam) && preSeriesParam > 0
      ? String(preSeriesParam)
      : "",
  );
  const [selectedPartOf, setSelectedPartOf] = useState<string>(() =>
    Number.isInteger(prePartParam) && prePartParam > 0
      ? String(prePartParam)
      : "",
  );
  const [manualNumber, setManualNumber] = useState("");
  const [title, setTitle] = useState("");
  const [blueprintInput, setBlueprintInput] = useState("");
  const [blueprintTouched, setBlueprintTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [author, setAuthor] = useState<AuthorSelection>(() => ({
    profileId: authorsQuery.isSuccess
      ? resolveDefaultAuthorId(currentProfileId, null, authors)
      : null,
    legacyName: "",
  }));
  const [authorInitialized, setAuthorInitialized] = useState(
    () => authorsQuery.isSuccess,
  );
  const [createdNorm, setCreatedNorm] = useState<Norm | null>(null);

  const effectiveSeriesCode = useMemo(() => {
    if (
      selectedSeriesCode &&
      seriesList.some((item) => String(item.code) === selectedSeriesCode)
    ) {
      return selectedSeriesCode;
    }
    const preferred =
      Number.isInteger(preSeriesParam) &&
      seriesList.some((item) => item.code === preSeriesParam)
        ? preSeriesParam
        : seriesList[0]?.code;
    return preferred !== undefined ? String(preferred) : "";
  }, [selectedSeriesCode, seriesList, preSeriesParam]);

  const effectivePartOf = useMemo(() => {
    if (
      selectedPartOf &&
      baseNorms.some((item) => String(item.number) === selectedPartOf)
    ) {
      return selectedPartOf;
    }
    const preferred =
      Number.isInteger(prePartParam) &&
      baseNorms.some((item) => item.number === prePartParam)
        ? prePartParam
        : baseNorms[0]?.number;
    return preferred !== undefined ? String(preferred) : "";
  }, [selectedPartOf, baseNorms, prePartParam]);

  useEffect(() => {
    if (authorInitialized || !authorsQuery.isSuccess) {
      return;
    }
    const defaultId = resolveDefaultAuthorId(currentProfileId, null, authors);
    setAuthor({ profileId: defaultId, legacyName: "" });
    setAuthorInitialized(true);
  }, [authorInitialized, authorsQuery.isSuccess, currentProfileId, authors]);

  const seriesByCode = useMemo(
    () => new Map(seriesList.map((item) => [item.code, item])),
    [seriesList],
  );

  const groupedSeriesOptions = useMemo(() => {
    const groupCodes = Array.from(
      new Set(seriesList.map((item) => groupOf(item.code))),
    ).sort((a, b) => a - b);
    return groupCodes.map((code) => ({
      code,
      label: groupFullLabel(groupsList, code),
      items: seriesList.filter((item) => groupOf(item.code) === code),
    }));
  }, [seriesList, groupsList]);

  const numericSeries = Number.parseInt(effectiveSeriesCode, 10);
  const numericPartOf = Number.parseInt(effectivePartOf, 10);
  const numericManual = Number.parseInt(manualNumber, 10);

  const nextQueryParams = useMemo(() => {
    if (
      mode === "auto" &&
      Number.isInteger(numericSeries) &&
      numericSeries > 0
    ) {
      return { series: numericSeries };
    }
    if (
      mode === "part" &&
      Number.isInteger(numericPartOf) &&
      numericPartOf > 0
    ) {
      return { partOf: numericPartOf };
    }
    return null;
  }, [mode, numericSeries, numericPartOf]);

  const nextQuery = useQuery({
    queryKey: normenKeys.next(nextQueryParams ?? {}),
    queryFn: () => fetchNextNumber(nextQueryParams ?? {}),
    enabled: nextQueryParams !== null && createdNorm === null,
    retry: false,
  });

  const preview = useMemo(() => {
    if (mode === "manual") {
      if (!Number.isInteger(numericManual) || numericManual <= 0) {
        return null;
      }
      return {
        number: numericManual,
        part: 0,
        ibsoId: formatIbsoId(numericManual, 0),
      };
    }
    return nextQuery.data ?? null;
  }, [mode, numericManual, nextQuery.data]);

  const previewSeriesLine = useMemo(() => {
    if (mode !== "manual" && nextQuery.isError) {
      return nextQuery.error instanceof Error
        ? nextQuery.error.message
        : "Keine freie Nummer verfügbar.";
    }
    if (!preview) {
      return "";
    }
    const targetSeries = seriesByCode.get(seriesOf(preview.number));
    if (mode === "manual") {
      if (preview.number % 100 === 0 || !targetSeries) {
        return "Keine passende Reihe";
      }
      const taken = normsList.some((norm) => norm.number === preview.number);
      if (taken) {
        return `IBSO ${preview.number} ist bereits vergeben`;
      }
    }
    return targetSeries
      ? `Reihe IBSO ${targetSeries.code} · ${targetSeries.title}`
      : "";
  }, [
    mode,
    nextQuery.isError,
    nextQuery.error,
    preview,
    seriesByCode,
    normsList,
  ]);

  const displayedBlueprintName = blueprintTouched
    ? blueprintInput
    : preview && title.trim()
      ? defaultBlueprintName(preview.number, preview.part, title)
      : "";

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    toast(
      ok
        ? { title: `„${text}“ kopiert`, variant: "success" }
        : { title: "Kopieren nicht möglich", variant: "danger" },
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const origin = event.currentTarget
      .querySelector('button[type="submit"]')
      ?.getBoundingClientRect();

    const input: Parameters<typeof createMutation.mutateAsync>[0] = {
      title,
      description,
      tags,
      blueprintName: blueprintTouched ? blueprintInput : "",
      createdById: author.profileId,
      createdByName: author.legacyName,
    };

    if (mode === "auto") {
      input.seriesCode = numericSeries;
    } else if (mode === "part") {
      input.partOf = numericPartOf;
    } else {
      input.number = numericManual;
    }

    try {
      const created = await createMutation.mutateAsync(input);
      notifyNormCreated(origin);
      setCreatedNorm(created);
      toast({
        title: `${created.ibsoId} registriert`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Norm konnte nicht angelegt werden",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  function handleResetForAnother(seriesCode: number) {
    setCreatedNorm(null);
    setMode("auto");
    setSelectedSeriesCode(String(seriesCode));
    setManualNumber("");
    setTitle("");
    setBlueprintInput("");
    setBlueprintTouched(false);
    setDescription("");
    setTags("");
  }

  const isLoading =
    seriesQuery.isPending ||
    normsQuery.isPending ||
    groupsQuery.isPending ||
    authorsQuery.isPending;
  const error =
    seriesQuery.error ??
    normsQuery.error ??
    groupsQuery.error ??
    authorsQuery.error;

  if (isLoading) {
    return (
      <LoadingState
        label="ID-Generator wird geladen …"
        detail="Normreihen und nächste freie Nummern werden ermittelt."
      />
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Verbindung gestört"
        message={error.message}
        onRetry={() => {
          void seriesQuery.refetch();
          void normsQuery.refetch();
          void groupsQuery.refetch();
          void authorsQuery.refetch();
        }}
      />
    );
  }

  if (seriesList.length === 0) {
    return (
      <EmptyState
        title="Keine Normreihen"
        description="Lege zuerst auf der Normtafel eine Reihe an."
        action={
          <Button variant="primary" asChild>
            <Link to="/normen">Zur Normtafel</Link>
          </Button>
        }
      />
    );
  }

  if (createdNorm) {
    const createdSeries = seriesByCode.get(createdNorm.seriesCode);
    const blueprint = createdNorm.blueprintName || createdNorm.ibsoId;

    return (
      <div className="max-w-xl space-y-6">
        <div className="space-y-2">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
            Norm angelegt
          </p>
          <h1 className="font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
            ID vergeben
          </h1>
        </div>

        <NormPlate
          label="IBSO · Registriert"
          ibsoId={createdNorm.ibsoId}
          title={createdNorm.title}
          seriesLine={`Reihe IBSO ${createdNorm.seriesCode}${createdSeries ? ` · ${createdSeries.title}` : ""}`}
        />

        <div className="flex flex-wrap gap-3">
          <Button variant="primary" onClick={() => void handleCopy(blueprint)}>
            <Copy className="h-4 w-4" strokeWidth={2.25} />
            Bauplanname kopieren
          </Button>
          <Button
            variant="default"
            onClick={() => void handleCopy(createdNorm.ibsoId)}
          >
            <Copy className="h-4 w-4" strokeWidth={2.25} />
            ID kopieren
          </Button>
          <Button variant="ghost" asChild>
            <Link to={`/norm/${createdNorm.id}`}>Zur Norm</Link>
          </Button>
          <Button
            variant="ghost"
            onClick={() => handleResetForAnother(createdNorm.seriesCode)}
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            Weitere Norm
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          ID-Generator
        </p>
        <h1 className="font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
          Neue Norm
        </h1>
        <p className="max-w-2xl text-base text-fg-dim">
          Reihe wählen, Bauplan beschreiben – die IBSO-Nummer wird automatisch
          fortlaufend vergeben und ist sofort für alle sichtbar.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Panel>
          <form
            onSubmit={(event) => void handleSubmit(event)}
            autoComplete="off"
            className="space-y-5"
          >
            <div className="space-y-1.5">
              <span className="block font-wide text-[11px] font-extrabold uppercase tracking-[0.1em] text-fg-dim">
                Nummernvergabe
              </span>
              <SegmentedControl
                ariaLabel="Nummernvergabe"
                options={MODE_OPTIONS}
                value={mode}
                onValueChange={setMode}
              />
            </div>

            {mode === "auto" && (
              <Field label="Normreihe" htmlFor="gen-series">
                <Select
                  value={effectiveSeriesCode}
                  onValueChange={setSelectedSeriesCode}
                >
                  <SelectTrigger id="gen-series">
                    <SelectValue placeholder="Reihe wählen" />
                  </SelectTrigger>
                  <SelectContent>
                    {groupedSeriesOptions.map((group) => (
                      <SelectGroup key={group.code}>
                        <SelectLabel>{group.label}</SelectLabel>
                        {group.items.map((item) => (
                          <SelectItem key={item.code} value={String(item.code)}>
                            IBSO {item.code} - {item.title}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {mode === "part" && (
              <Field
                label="Teil von Norm"
                htmlFor="gen-partof"
                hint="Für Varianten eines Bauplans, z. B. IBSO 1101-1 (Mk1) und 1101-2 (Mk2)."
              >
                {baseNorms.length > 0 ? (
                  <Select
                    value={effectivePartOf}
                    onValueChange={setSelectedPartOf}
                  >
                    <SelectTrigger id="gen-partof">
                      <SelectValue placeholder="Basisnorm wählen" />
                    </SelectTrigger>
                    <SelectContent>
                      {baseNorms.map((item) => (
                        <SelectItem
                          key={item.number}
                          value={String(item.number)}
                        >
                          IBSO {item.number} – {item.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="border-[length:var(--border)] border-dashed border-line bg-bg px-3 py-2.5 text-sm text-fg-faint">
                    Noch keine Normen vorhanden. Lege zuerst eine Basisnorm an.
                  </p>
                )}
              </Field>
            )}

            {mode === "manual" && (
              <Field
                label="Wunschnummer"
                htmlFor="gen-number"
                required
                hint="Muss in einer bestehenden Reihe liegen und noch frei sein."
              >
                <Input
                  id="gen-number"
                  type="number"
                  mono
                  min={1001}
                  max={9999}
                  value={manualNumber}
                  onChange={(event) => setManualNumber(event.target.value)}
                  placeholder="z. B. 1105"
                  required
                />
              </Field>
            )}

            <Field label="Titel der Norm" htmlFor="gen-title" required>
              <Input
                id="gen-title"
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="z. B. Standard-Fundamentraster 8×8 m"
                required
              />
            </Field>

            <Field
              label="Bauplanname im Spiel"
              htmlFor="gen-bp"
              hint="So sollte der Blueprint im Bauplan-Designer heißen."
            >
              <Input
                id="gen-bp"
                mono
                maxLength={200}
                value={displayedBlueprintName}
                onChange={(event) => {
                  const next = event.target.value;
                  setBlueprintInput(next);
                  setBlueprintTouched(next.trim() !== "");
                }}
                placeholder="Wird automatisch mit der ID vorbelegt"
              />
            </Field>

            <Field label="Beschreibung" htmlFor="gen-desc">
              <Textarea
                id="gen-desc"
                maxLength={5000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Maße, Ein-/Ausgänge, Durchsatz, Hinweise zur Verwendung …"
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Autor (optional)" htmlFor="gen-author">
                <AuthorSelect
                  id="gen-author"
                  authors={authors}
                  value={author}
                  onChange={setAuthor}
                />
              </Field>

              <Field label="Tags" htmlFor="gen-tags">
                <Input
                  id="gen-tags"
                  maxLength={300}
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  placeholder="Komma-getrennt, z. B. Fundament, Mk2, Zug"
                />
              </Field>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                disabled={
                  createMutation.isPending ||
                  (mode === "part" && baseNorms.length === 0)
                }
              >
                <Check className="h-4 w-4" strokeWidth={2.75} />
                Norm anlegen &amp; ID vergeben
              </Button>
            </div>
          </form>
        </Panel>

        <aside className="order-first space-y-4 lg:sticky lg:top-28 lg:order-last">
          <NormPlate
            label="IBSO · Vorschau"
            ibsoId={preview ? preview.ibsoId : "IBSO ····"}
            title={title.trim() || "Titel der Norm"}
            seriesLine={previewSeriesLine}
            loading={mode !== "manual" && nextQuery.isFetching}
          />
          <p className="text-xs leading-relaxed text-fg-faint">
            Die endgültige Nummer wird beim Speichern vergeben. Legt jemand
            anderes gleichzeitig eine Norm in derselben Reihe an, rückt sie
            automatisch eine Stelle weiter.
          </p>
        </aside>
      </div>
    </div>
  );
}

/**
 * „+ Neu → Neue Norm“ (`?neu=1`) startet den Generator frisch, auch wenn er
 * schon offen ist oder die letzte Norm noch angezeigt wird.
 */
export function GeneratorPage() {
  const [resetCount, setResetCount] = useState(0);
  useCreateIntent(() => setResetCount((count) => count + 1));
  return <GeneratorForm key={resetCount} />;
}
