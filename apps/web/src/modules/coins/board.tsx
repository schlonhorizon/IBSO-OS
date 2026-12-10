import {
  normalizeTafelDesign,
  normalizeTafelFormat,
  type SessionProfile,
} from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, Megaphone, Palette, ShoppingBag, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { TafelPreview } from "../../core/tafel-slot";
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  SegmentedControl,
  StatGrid,
  StatItem,
} from "../../ui";
import { type Board, coinKeys, fetchBoard } from "./api";
import { TafelEditorDialog, tafelFormatLabel } from "./tafel-editor";

type SortMode = "earned" | "balance";

const sortOptions: ReadonlyArray<{ value: SortMode; label: string }> = [
  { value: "earned", label: "Verdiente Coins" },
  { value: "balance", label: "Aktuelles Guthaben" },
];

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Reihenfolge der Rangliste; auch vom Hub-Widget genutzt. */
export function sortRanking(ranking: Board["ranking"], sortBy: SortMode) {
  return [...ranking].sort((a, b) =>
    sortBy === "earned"
      ? b.earned - a.earned ||
        b.balance - a.balance ||
        a.name.localeCompare(b.name, "de")
      : b.balance - a.balance ||
        b.earned - a.earned ||
        a.name.localeCompare(b.name, "de"),
  );
}

function cosmeticMap(cosmetics: Board["cosmetics"]) {
  const frames = new Map<string, string>();
  const colors = new Map<string, string>();
  const styles = new Map<string, string>();
  for (const item of cosmetics) {
    if (item.kind === "frame") frames.set(item.slug, item.value);
    if (item.kind === "name-color") colors.set(item.slug, item.value);
    if (item.kind === "name-style") styles.set(item.slug, item.value);
  }
  return { frames, colors, styles };
}

export function BoardPage() {
  const [sortBy, setSortBy] = useState<SortMode>("earned");
  const [editingId, setEditingId] = useState<number | null>(null);
  const profile =
    useQueryClient().getQueryData<SessionProfile>(sessionQueryKey);
  const board = useQuery({
    queryKey: coinKeys.board,
    queryFn: fetchBoard,
    refetchInterval: 60_000,
  });

  const sortedRanking = useMemo(
    () => (board.data ? sortRanking(board.data.ranking, sortBy) : []),
    [board.data, sortBy],
  );

  const cosmetics = useMemo(
    () => (board.data ? cosmeticMap(board.data.cosmetics) : null),
    [board.data],
  );

  const leader = sortedRanking[0];
  const totalEarned = sortedRanking.reduce(
    (sum, entry) => sum + entry.earned,
    0,
  );
  const totalBalance = sortedRanking.reduce(
    (sum, entry) => sum + entry.balance,
    0,
  );

  return (
    <div className="space-y-6" data-coin-own-render="">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
            Daten-Tafel · Intergalaktische Münzstelle
          </p>
          <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
            Münztafel
          </h1>
        </div>
        <Button variant="primary" asChild>
          <Link to="/shop">
            <ShoppingBag
              className="h-4 w-4"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            Zum IBSO-Shop
          </Link>
        </Button>
      </header>

      {board.isPending ? (
        <LoadingState label="Münztafel wird geladen …" />
      ) : board.isError ? (
        <ErrorState
          title="Münztafel nicht erreichbar"
          message={board.error.message}
          onRetry={() => void board.refetch()}
        />
      ) : (
        <>
          <Panel accent="orange" className="p-4 sm:p-6">
            <PanelHeader>
              <PanelTitle>Gesamtstand der Münzstelle</PanelTitle>
              <Badge variant="accent">Live-Daten-Tafel</Badge>
            </PanelHeader>
            <StatGrid columns={3}>
              <StatItem
                label="Spitzenreiter"
                value={leader ? leader.name : "–"}
                variant="label"
              />
              <StatItem
                label="Gesamt verdient"
                value={`${totalEarned} Coins`}
                variant="mono"
              />
              <StatItem
                label="Im Umlauf"
                value={`${totalBalance} Coins`}
                variant="mono"
              />
            </StatGrid>
          </Panel>

          <Panel className="p-4 sm:p-6">
            <PanelHeader className="flex-wrap gap-3">
              <div className="flex items-center gap-2">
                <Trophy
                  className="h-5 w-5 text-accent"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <PanelTitle>Rangliste</PanelTitle>
              </div>
              <div className="w-full sm:w-80">
                <SegmentedControl
                  ariaLabel="Rangliste sortieren"
                  options={sortOptions}
                  value={sortBy}
                  onValueChange={setSortBy}
                />
              </div>
            </PanelHeader>

            {sortedRanking.length ? (
              <ol className="divide-y divide-line-soft">
                {sortedRanking.map((entry, index) => {
                  const frame = cosmetics?.frames.get(entry.slug);
                  const nameStyle = cosmetics?.styles.get(entry.slug);
                  const nameColor = nameStyle
                    ? undefined
                    : cosmetics?.colors.get(entry.slug);
                  return (
                    <li
                      key={entry.slug}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-9 shrink-0 font-mono text-sm font-bold text-accent">
                          #{String(index + 1).padStart(2, "0")}
                        </span>
                        <span data-coin-frame={frame}>
                          <Avatar
                            src={entry.photo}
                            alt={entry.name}
                            size="sm"
                          />
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/profil/${encodeURIComponent(entry.slug)}#muenzkonto`}
                            className="block wrap-anywhere font-extrabold font-wide uppercase text-fg hover:text-link"
                            data-coin-name-style={nameStyle}
                            data-coin-name-color={nameColor}
                          >
                            {entry.name}
                          </Link>
                          <p className="wrap-anywhere font-mono text-xs text-fg-dim">
                            {entry.title}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={sortBy === "earned" ? "accent" : "neutral"}
                        >
                          Verdient · {entry.earned}
                        </Badge>
                        <Badge
                          variant={sortBy === "balance" ? "accent" : "neutral"}
                        >
                          Guthaben · {entry.balance}
                        </Badge>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <EmptyState title="Noch keine Konten vorhanden" />
            )}
          </Panel>

          <Panel accent="blue" className="p-4 sm:p-6">
            <PanelHeader>
              <div className="flex items-center gap-2">
                <Megaphone
                  className="h-5 w-5 text-link"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <PanelTitle>Eigene Tafeln (24 Stunden)</PanelTitle>
              </div>
              <Badge variant="valid">
                {board.data.spotlights.length} aktiv
              </Badge>
            </PanelHeader>

            {board.data.spotlights.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {board.data.spotlights.map((spotlight) => {
                  const format = normalizeTafelFormat(spotlight.format);
                  const design = normalizeTafelDesign(spotlight.design);
                  const isOwn = profile?.slug === spotlight.slug;
                  return (
                    <article
                      key={spotlight.id}
                      className="space-y-3 border-[length:var(--border)] border-orange bg-bg p-4 fx-shadow-hard-accent"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold uppercase tracking-[0.08em] text-accent">
                        <span className="inline-flex items-center gap-1.5">
                          <Award
                            className="h-3.5 w-3.5"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                          <Link
                            to={`/profil/${encodeURIComponent(spotlight.slug)}`}
                            className="underline"
                          >
                            {spotlight.name}
                          </Link>
                          <span>· {tafelFormatLabel(format)}</span>
                        </span>
                        {spotlight.expiresAt && (
                          <time
                            dateTime={spotlight.expiresAt}
                            className="text-fg-dim"
                          >
                            Bis{" "}
                            {dateFormat.format(new Date(spotlight.expiresAt))}
                          </time>
                        )}
                      </div>
                      <TafelPreview
                        format={format}
                        text={spotlight.text ?? ""}
                        buyerName={spotlight.name}
                        design={design}
                      />
                      {isOwn && (
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="default"
                            type="button"
                            onClick={() => setEditingId(spotlight.id)}
                          >
                            <Palette
                              className="h-3.5 w-3.5"
                              strokeWidth={2.25}
                              aria-hidden="true"
                            />
                            Tafel gestalten
                          </Button>
                        </div>
                      )}
                      {isOwn && editingId === spotlight.id && (
                        <TafelEditorDialog
                          open
                          onOpenChange={(next) => {
                            if (!next) setEditingId(null);
                          }}
                          entryId={spotlight.id}
                          format={format}
                          buyerName={spotlight.name}
                          initialText={spotlight.text ?? ""}
                          initialDesign={design}
                          expiresAt={spotlight.expiresAt}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="Keine eigene Tafel gebucht"
                description="Im IBSO-Shop kannst du für 24 Stunden deine eigene Durchsage schalten."
                action={
                  <Button variant="primary" asChild>
                    <Link to="/shop">Eigene Tafel buchen</Link>
                  </Button>
                }
              />
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
