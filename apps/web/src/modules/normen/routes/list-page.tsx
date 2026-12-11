import { groupOf, type Norm } from "@ibso/shared";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../../../ui";
import {
  useAuthorsQuery,
  useGroupsQuery,
  useNormsQuery,
  useSeriesQuery,
} from "../api";
import { SeriesDialog } from "../components/series-dialog";
import { readCollapsedSeries, writeCollapsedSeries } from "../storage";
import { groupFullLabel, normCreatorDisplay } from "../utils";

const ALL_VALUE = "__all";
const NONE_AUTHOR_VALUE = "__none";

export function ListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const seriesQuery = useSeriesQuery();
  const normsQuery = useNormsQuery();
  const groupsQuery = useGroupsQuery();
  const authorsQuery = useAuthorsQuery();

  const [collapsedSeries, setCollapsedSeries] = useState<Set<number>>(() =>
    readCollapsedSeries(),
  );
  const [editingSeriesOpen, setEditingSeriesOpen] = useState(false);

  const seriesList = seriesQuery.data ?? [];
  const normsList = normsQuery.data ?? [];
  const groupsList = groupsQuery.data ?? [];
  const authors = authorsQuery.data?.authors ?? [];

  const q = searchParams.get("q") ?? "";
  const reiheParam = searchParams.get("reihe") ?? "";
  const autorParam = searchParams.get("autor") ?? "";

  const selectedSeriesCode = reiheParam
    ? Number.parseInt(reiheParam, 10)
    : null;
  const selectedSeries =
    selectedSeriesCode !== null && Number.isInteger(selectedSeriesCode)
      ? (seriesList.find((item) => item.code === selectedSeriesCode) ?? null)
      : null;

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

  const legacyAuthorNames = useMemo(() => {
    const knownNames = new Set(
      authors.map((author) => author.name.toLowerCase()),
    );
    const knownSlugs = new Set(
      authors.map((author) => author.slug.toLowerCase()),
    );
    const names = new Set<string>();
    for (const norm of normsList) {
      if (norm.createdBy) {
        continue;
      }
      const trimmed = norm.createdByName.trim();
      if (
        trimmed &&
        !knownNames.has(trimmed.toLowerCase()) &&
        !knownSlugs.has(trimmed.toLowerCase())
      ) {
        names.add(trimmed);
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, "de"));
  }, [authors, normsList]);

  function updateFilter(patch: { q?: string; reihe?: string; autor?: string }) {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) {
        continue;
      }
      const trimmed = key === "q" ? value : value.trim();
      if (!trimmed || trimmed === ALL_VALUE) {
        next.delete(key);
      } else {
        next.set(key, trimmed);
      }
    }
    setSearchParams(next, { replace: true });
  }

  function resetFilters() {
    setSearchParams(new URLSearchParams(), { replace: true });
  }

  const filteredNorms = useMemo(() => {
    const term = q.trim().toLowerCase();
    const authorFilter = autorParam.trim();
    const matchedProfile =
      authorFilter && authorFilter !== NONE_AUTHOR_VALUE
        ? authors.find(
            (author) =>
              author.slug.toLowerCase() === authorFilter.toLowerCase() ||
              author.name.toLowerCase() === authorFilter.toLowerCase(),
          )
        : undefined;

    return normsList.filter((norm) => {
      if (
        selectedSeriesCode !== null &&
        Number.isInteger(selectedSeriesCode) &&
        norm.seriesCode !== selectedSeriesCode
      ) {
        return false;
      }

      if (authorFilter) {
        if (authorFilter === NONE_AUTHOR_VALUE) {
          if (norm.createdById !== null || norm.createdByName.trim() !== "") {
            return false;
          }
        } else if (matchedProfile) {
          const matchesId = norm.createdById === matchedProfile.id;
          const matchesText =
            norm.createdByName.trim().toLowerCase() ===
            matchedProfile.name.toLowerCase();
          if (!matchesId && !matchesText) {
            return false;
          }
        } else if (
          normCreatorDisplay(norm).toLowerCase() !== authorFilter.toLowerCase()
        ) {
          return false;
        }
      }

      if (term) {
        const haystack = [
          norm.ibsoId,
          String(norm.number),
          norm.title,
          norm.blueprintName,
          norm.tags,
          norm.description,
          normCreatorDisplay(norm),
        ];
        if (!haystack.some((value) => value.toLowerCase().includes(term))) {
          return false;
        }
      }

      return true;
    });
  }, [normsList, q, autorParam, authors, selectedSeriesCode]);

  const groupedHits = useMemo(() => {
    const map = new Map<number, Norm[]>();
    for (const norm of filteredNorms) {
      const list = map.get(norm.seriesCode) ?? [];
      list.push(norm);
      map.set(norm.seriesCode, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredNorms]);

  const visibleSeriesCodes = useMemo(
    () => groupedHits.map(([code]) => code),
    [groupedHits],
  );
  const allVisibleCollapsed =
    visibleSeriesCodes.length > 0 &&
    visibleSeriesCodes.every((code) => collapsedSeries.has(code));

  function toggleSeries(code: number) {
    setCollapsedSeries((previous) => {
      const next = new Set(previous);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      writeCollapsedSeries(next);
      return next;
    });
  }

  function toggleAllVisibleSeries() {
    setCollapsedSeries((previous) => {
      const next = new Set(previous);
      if (allVisibleCollapsed) {
        for (const code of visibleSeriesCodes) {
          next.delete(code);
        }
      } else {
        for (const code of visibleSeriesCodes) {
          next.add(code);
        }
      }
      writeCollapsedSeries(next);
      return next;
    });
  }

  const authorSelectValue = useMemo(() => {
    if (!autorParam) {
      return ALL_VALUE;
    }
    if (autorParam === NONE_AUTHOR_VALUE) {
      return NONE_AUTHOR_VALUE;
    }
    const matched = authors.find(
      (author) =>
        author.slug.toLowerCase() === autorParam.toLowerCase() ||
        author.name.toLowerCase() === autorParam.toLowerCase(),
    );
    if (matched) {
      return matched.slug;
    }
    return autorParam;
  }, [autorParam, authors]);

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
        label="Verzeichnis wird geladen …"
        detail="Alle eingetragenen Normen werden abgerufen."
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

  const hasActiveFilters = Boolean(q.trim() || reiheParam || autorParam);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Verzeichnis
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
            {selectedSeries ? `IBSO ${selectedSeries.code}` : "Alle Normen"}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {selectedSeries && (
              <Button
                variant="ghost"
                onClick={() => setEditingSeriesOpen(true)}
              >
                <Pencil className="h-4 w-4" strokeWidth={2.25} />
                Reihe bearbeiten
              </Button>
            )}
            <Button variant="ghost" asChild>
              <a href="/api/normen/export" download>
                <Download className="h-4 w-4" strokeWidth={2.25} />
                Export (JSON)
              </a>
            </Button>
            <Button variant="primary" asChild>
              <Link
                to={
                  selectedSeries ? `/neu?reihe=${selectedSeries.code}` : "/neu"
                }
              >
                <Plus className="h-4 w-4" strokeWidth={2.75} />
                Norm anlegen
              </Link>
            </Button>
          </div>
        </div>
        <p className="max-w-2xl wrap-anywhere text-base text-fg-dim">
          {selectedSeries
            ? `${selectedSeries.title}${selectedSeries.description ? ` – ${selectedSeries.description}` : ""}`
            : "Alle Baupläne mit ihrer IBSO-Nummer. Suche nach Nummer, Titel, Bauplanname, Tag oder Autor."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_240px_200px]">
        <Input
          type="search"
          value={q}
          onChange={(event) => updateFilter({ q: event.target.value })}
          placeholder="Suchen … z. B. 1104, Rauchkraftwerk, Zug"
          aria-label="Suche"
          className="border-strong text-base"
        />

        <Select
          value={reiheParam || ALL_VALUE}
          onValueChange={(value) => updateFilter({ reihe: value })}
        >
          <SelectTrigger aria-label="Reihe">
            <SelectValue placeholder="Alle Reihen" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Alle Reihen</SelectItem>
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

        <Select
          value={authorSelectValue}
          onValueChange={(value) => updateFilter({ autor: value })}
        >
          <SelectTrigger aria-label="Autor">
            <SelectValue placeholder="Alle Autoren" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>Alle Autoren</SelectItem>
            {authors.map((author) => (
              <SelectItem key={author.id} value={author.slug}>
                {author.name}
              </SelectItem>
            ))}
            {legacyAuthorNames.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
            <SelectItem value={NONE_AUTHOR_VALUE}>Ohne Autor</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {groupedHits.length === 0 ? (
        normsList.length === 0 ? (
          <EmptyState
            title="Noch keine Normen"
            description="Leg die erste Norm über „+ Norm anlegen“ an."
            action={
              <Button variant="primary" asChild>
                <Link to="/neu">
                  <Plus className="h-4 w-4" strokeWidth={2.75} />
                  Erste Norm anlegen
                </Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Keine Treffer"
            description="Suche oder Filter anpassen."
            action={
              hasActiveFilters ? (
                <Button variant="ghost" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={2.25} />
                  Filter zurücksetzen
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
            <span>
              {filteredNorms.length}{" "}
              {filteredNorms.length === 1 ? "Norm" : "Normen"} in{" "}
              {groupedHits.length}{" "}
              {groupedHits.length === 1 ? "Reihe" : "Reihen"}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.25} />
                  Filter leeren
                </Button>
              )}
              {groupedHits.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleAllVisibleSeries}
                >
                  {allVisibleCollapsed ? (
                    <>
                      <ChevronsUpDown className="h-4 w-4" strokeWidth={2.25} />
                      Alle Reihen aufklappen
                    </>
                  ) : (
                    <>
                      <ChevronsDownUp className="h-4 w-4" strokeWidth={2.25} />
                      Alle Reihen einklappen
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>

          <div className="min-w-0 border-[length:var(--border)] border-line bg-surface">
            {groupedHits.map(([seriesCode, norms]) => {
              const info = seriesByCode.get(seriesCode);
              const isCollapsed = collapsedSeries.has(seriesCode);

              return (
                <Collapsible
                  key={seriesCode}
                  open={!isCollapsed}
                  onOpenChange={() => toggleSeries(seriesCode)}
                  asChild
                >
                  <section className="min-w-0 border-b-[length:var(--border)] border-line last:border-b-0">
                    <CollapsibleTrigger variant="bar">
                      <span className="shrink-0 font-mono text-sm font-bold whitespace-nowrap text-accent">
                        IBSO {seriesCode}
                      </span>
                      <span className="min-w-0 flex-1 wrap-anywhere font-wide text-[13px] font-extrabold uppercase tracking-[0.04em] text-fg">
                        {info?.title ?? ""}
                      </span>
                      <span className="shrink-0 font-mono text-xs font-bold text-fg-faint">
                        {norms.length}
                      </span>
                    </CollapsibleTrigger>

                    <CollapsibleContent className="border-t-[length:var(--border)] border-line">
                      {norms.map((norm) => {
                        const author = normCreatorDisplay(norm);
                        return (
                          <Link
                            key={norm.id}
                            to={`/norm/${norm.id}`}
                            className="group grid grid-cols-[120px_minmax(0,1fr)] items-center gap-4 border-b border-line-soft border-l-[length:var(--stripe)] border-l-transparent px-3 py-3 text-fg no-underline fx-transition-fast last:border-b-0 hover:border-l-neon hover:bg-hover hover:no-underline md:grid-cols-[150px_minmax(0,1fr)_280px]"
                          >
                            <span className="font-mono text-sm font-bold whitespace-nowrap text-fg group-hover:text-accent group-hover:fx-text-glow">
                              {norm.ibsoId}
                            </span>
                            <span className="min-w-0">
                              <span className="block wrap-anywhere font-bold text-fg">
                                {norm.title}
                              </span>
                              {author && (
                                <span className="mt-0.5 block text-xs font-semibold text-fg-faint">
                                  {author}
                                </span>
                              )}
                            </span>
                            <span
                              title={norm.blueprintName}
                              className="hidden truncate font-mono text-xs text-fg-dim md:block"
                            >
                              {norm.blueprintName || "–"}
                            </span>
                          </Link>
                        );
                      })}
                    </CollapsibleContent>
                  </section>
                </Collapsible>
              );
            })}
          </div>
        </div>
      )}

      {selectedSeries && (
        <SeriesDialog
          open={editingSeriesOpen}
          onOpenChange={setEditingSeriesOpen}
          groupCode={null}
          existing={selectedSeries}
          allSeries={seriesList}
          groups={groupsList}
          onDeleted={() => navigate("/normen")}
        />
      )}
    </div>
  );
}
