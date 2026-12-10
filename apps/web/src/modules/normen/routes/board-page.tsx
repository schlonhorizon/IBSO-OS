import { groupLabel, groupOf } from "@ibso/shared";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  Pencil,
  Plus,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ErrorState,
  LoadingState,
  Tile,
  TileCode,
  TileMeta,
  TileTitle,
} from "../../../ui";
import { useGroupsQuery, useNormsQuery, useSeriesQuery } from "../api";
import { GroupDialog } from "../components/group-dialog";
import { SeriesDialog } from "../components/series-dialog";
import { readCollapsedGroups, writeCollapsedGroups } from "../storage";
import { groupTitleOf } from "../utils";

const NEW_GROUP_PARAM = "hauptgruppe";

export function BoardPage() {
  const seriesQuery = useSeriesQuery();
  const normsQuery = useNormsQuery();
  const groupsQuery = useGroupsQuery();

  const [collapsedGroups, setCollapsedGroups] = useState<Set<number>>(() =>
    readCollapsedGroups(),
  );
  const [editingGroupCode, setEditingGroupCode] = useState<number | null>(null);
  const [seriesDialogState, setSeriesDialogState] = useState<{
    open: boolean;
    groupCode: number | null;
  }>({ open: false, groupCode: null });

  // `?hauptgruppe=neu` (Knopf im Hub-Kopf) öffnet den Dialog und verschwindet danach aus der Adresse.
  const [searchParams, setSearchParams] = useSearchParams();
  const newGroupRequested = searchParams.get(NEW_GROUP_PARAM) === "neu";
  useEffect(() => {
    if (!newGroupRequested) {
      return;
    }
    setSeriesDialogState({ open: true, groupCode: null });
    const next = new URLSearchParams(searchParams);
    next.delete(NEW_GROUP_PARAM);
    setSearchParams(next, { replace: true });
  }, [newGroupRequested, searchParams, setSearchParams]);

  const seriesList = seriesQuery.data ?? [];
  const normsList = normsQuery.data ?? [];
  const groupsList = groupsQuery.data ?? [];

  const groupCodes = useMemo(() => {
    const codes = new Set<number>([1000, 2000, 3000]);
    for (const item of seriesList) {
      codes.add(groupOf(item.code));
    }
    return Array.from(codes).sort((a, b) => a - b);
  }, [seriesList]);

  const allCollapsed =
    groupCodes.length > 0 &&
    groupCodes.every((code) => collapsedGroups.has(code));

  function toggleGroup(code: number) {
    setCollapsedGroups((previous) => {
      const next = new Set(previous);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      writeCollapsedGroups(next);
      return next;
    });
  }

  function toggleAllGroups() {
    setCollapsedGroups(() => {
      const next = allCollapsed ? new Set<number>() : new Set(groupCodes);
      writeCollapsedGroups(next);
      return next;
    });
  }

  const isLoading =
    seriesQuery.isPending || normsQuery.isPending || groupsQuery.isPending;
  const error = seriesQuery.error ?? normsQuery.error ?? groupsQuery.error;

  if (isLoading) {
    return (
      <LoadingState
        label="Normtafel wird geladen …"
        detail="Normreihen, Hauptgruppen und Kennzahlen werden vom IBSO-Mainframe abgerufen."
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
        }}
      />
    );
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-wider text-2xl font-black uppercase leading-none tracking-[-0.02em] text-fg sm:text-4xl">
          Normtafel
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" asChild>
            <Link to="/neu">+ Neue Norm</Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              setSeriesDialogState({ open: true, groupCode: null })
            }
          >
            + Neue Hauptgruppe
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid w-full grid-cols-3 border-[length:var(--border)] border-line bg-surface sm:w-auto sm:min-w-[460px]">
          <div className="px-4 py-3.5 sm:px-6">
            <div className="font-wider text-2xl font-black leading-none text-fg sm:text-4xl">
              {groupCodes.length}
            </div>
            <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
              Hauptgruppen
            </div>
          </div>
          <div className="border-l-[length:var(--border)] border-line px-4 py-3.5 sm:px-6">
            <div className="font-wider text-2xl font-black leading-none text-fg sm:text-4xl">
              {seriesList.length}
            </div>
            <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
              Normreihen
            </div>
          </div>
          <div className="border-l-[length:var(--border)] border-line px-4 py-3.5 sm:px-6">
            <div className="font-wider text-2xl font-black leading-none text-fg sm:text-4xl">
              {normsList.length}
            </div>
            <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
              Normen gesamt
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={toggleAllGroups}>
            {allCollapsed ? (
              <>
                <ChevronsUpDown className="h-4 w-4" strokeWidth={2.25} />
                Alle aufklappen
              </>
            ) : (
              <>
                <ChevronsDownUp className="h-4 w-4" strokeWidth={2.25} />
                Alle einklappen
              </>
            )}
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <a href="/api/normen/export" download>
              <Download className="h-4 w-4" strokeWidth={2.25} />
              Export (JSON)
            </a>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
        {groupCodes.map((groupCode) => {
          const items = seriesList.filter(
            (item) => groupOf(item.code) === groupCode,
          );
          const totalNorms = items.reduce(
            (sum, item) => sum + item.normCount,
            0,
          );
          const name = groupTitleOf(groupsList, groupCode);
          const isCollapsed = collapsedGroups.has(groupCode);

          return (
            <Collapsible
              key={groupCode}
              open={!isCollapsed}
              onOpenChange={() => toggleGroup(groupCode)}
              asChild
            >
              <section className="flex min-w-0 flex-col gap-3">
                <div className="min-w-0 space-y-2">
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <CollapsibleTrigger variant="heading">
                      <span className="min-w-0 flex-1">
                        <span className="block wrap-anywhere font-mono text-xl font-bold leading-tight text-accent fx-text-glow">
                          {groupLabel(groupCode)}
                          {name && (
                            <span className="wrap-anywhere font-sans font-wide text-base font-black uppercase text-fg [text-shadow:none]">
                              {" "}
                              - {name}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-[11px] font-bold uppercase tracking-[0.1em] text-fg-faint">
                          {items.length}{" "}
                          {items.length === 1 ? "Reihe" : "Reihen"} ·{" "}
                          {totalNorms} {totalNorms === 1 ? "Norm" : "Normen"}
                        </span>
                      </span>
                    </CollapsibleTrigger>

                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      onClick={() => setEditingGroupCode(groupCode)}
                      title="Hauptgruppe benennen"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={2.25} />
                      {name ? "Umbenennen" : "Benennen"}
                    </Button>
                  </div>
                  <div className="fx-neonline" aria-hidden="true" />
                </div>

                <CollapsibleContent className="flex flex-col gap-3">
                  {items.map((item) => (
                    <Tile key={item.code} asChild>
                      <Link to={`/verzeichnis?reihe=${item.code}`}>
                        <TileCode>IBSO {item.code}</TileCode>
                        <TileTitle>{item.title}</TileTitle>
                        <TileMeta>
                          <span>
                            {item.normCount}{" "}
                            {item.normCount === 1 ? "Norm" : "Normen"}
                          </span>
                          <span>
                            {item.nextNumber !== null ? (
                              <>
                                Nächste:{" "}
                                <strong className="font-mono text-tile-ink">
                                  {item.nextNumber}
                                </strong>
                              </>
                            ) : (
                              "voll"
                            )}
                          </span>
                        </TileMeta>
                      </Link>
                    </Tile>
                  ))}

                  <Tile variant="empty" asChild>
                    <button
                      type="button"
                      onClick={() =>
                        setSeriesDialogState({ open: true, groupCode })
                      }
                    >
                      <Plus className="h-4 w-4" strokeWidth={2.5} />
                      <span>{groupLabel(groupCode)} – Reihe anlegen</span>
                    </button>
                  </Tile>
                </CollapsibleContent>
              </section>
            </Collapsible>
          );
        })}
      </div>

      <GroupDialog
        groupCode={editingGroupCode}
        currentTitle={
          editingGroupCode !== null
            ? groupTitleOf(groupsList, editingGroupCode)
            : ""
        }
        onOpenChange={(open) => {
          if (!open) {
            setEditingGroupCode(null);
          }
        }}
      />

      <SeriesDialog
        open={seriesDialogState.open}
        onOpenChange={(open) =>
          setSeriesDialogState((previous) => ({ ...previous, open }))
        }
        groupCode={seriesDialogState.groupCode}
        allSeries={seriesList}
        groups={groupsList}
      />
    </div>
  );
}
