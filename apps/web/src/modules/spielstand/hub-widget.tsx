import { useQueries, useQuery } from "@tanstack/react-query";
import { Gauge, History } from "lucide-react";
import { Link } from "react-router";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { EmptyState, ErrorState, LoadingState, MeterBar } from "../../ui";
import { WidgetPanel } from "../../ui/panel";
import { archiveKey, fetchArchive, fetchSave } from "./api";
import { sortArchive } from "./derive";
import { playDelta, playHours, progressOf, sessionDiff } from "./report";
import { signed } from "./timeline";

function useNewestSaves() {
  const archive = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
  });
  const newest = archive.data ? sortArchive(archive.data).slice(0, 2) : [];
  const details = useQueries({
    queries: newest.map((save) => ({
      queryKey: [...archiveKey, String(save.id)],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchSave(String(save.id), signal),
    })),
  });
  return { archive, details };
}

/** Kennzahl für die App-Kachel: Spielzeit des neuesten Stands. */
export function SpielstandTileMetric() {
  const { data } = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
  });
  const newest = data ? sortArchive(data)[0] : undefined;
  return (
    <span>
      {newest
        ? `Spielzeit ${playHours(newest.playDurationSeconds)}`
        : "Noch kein Stand"}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-[var(--space-1)] border-t border-line-soft py-1 first:border-t-0">
      <dt className="text-sm text-fg-dim">{label}</dt>
      <dd className="m-0 font-mono text-sm font-bold tabular-nums">{value}</dd>
    </div>
  );
}

/** Breites Widget: „Seit der letzten Sitzung“ und „Spielfortschritt“. */
export function SpielstandHubWidget() {
  const { archive, details } = useNewestSaves();
  if (archive.isPending)
    return <LoadingState label="Spielstand wird geladen …" />;
  if (archive.isError)
    return (
      <ErrorState
        message={archive.error.message}
        onRetry={() => void archive.refetch()}
      />
    );
  const failed = details.find((query) => query.isError);
  if (failed?.error)
    return (
      <ErrorState
        message={failed.error.message}
        onRetry={() => void failed.refetch()}
      />
    );
  if (archive.data.length === 0)
    return (
      <EmptyState
        title="Noch kein Spielstand"
        description="Sobald ein Spielstand hochgeladen ist, erscheinen hier der Fortschritt und die Veränderungen seit der letzten Sitzung."
      />
    );
  if (details.some((query) => query.isPending))
    return <LoadingState label="Spielstand wird geladen …" />;

  const saves = details.flatMap((query) => (query.data ? [query.data] : []));
  const [latest] = sortArchive(saves);
  if (!latest) return null;
  const diff = sessionDiff(saves);
  const progress = progressOf(latest);

  return (
    <div className="grid min-w-0 gap-[var(--space-3)] md:grid-cols-2">
      <WidgetPanel
        accent="orange"
        icon={History}
        title="Seit der letzten Sitzung"
        titleId="hub-save-diff"
      >
        <div className="grid min-w-0 content-start gap-[var(--space-1)]">
          {diff ? (
            <>
              <p className="text-sm text-fg-dim">
                Vergleich der Stände vom{" "}
                <time dateTime={diff.from.savedAt}>
                  {saveDateTime.format(new Date(diff.from.savedAt))}
                </time>{" "}
                und{" "}
                <time dateTime={diff.to.savedAt}>
                  {saveDateTime.format(new Date(diff.to.savedAt))}
                </time>
                .
              </p>
              <dl className="m-0">
                <Row label="Gebäude" value={signed(diff.buildings)} />
                <Row label="HUB-Meilensteine" value={signed(diff.milestones)} />
                <Row label="MAM-Knoten" value={signed(diff.mam)} />
                <Row label="Sink-Punkte gesamt" value={signed(diff.sink)} />
                <Row label="Spielzeit" value={playDelta(diff.playSeconds)} />
              </dl>
              {diff.topPlayer && (
                <p className="text-sm">
                  Meiste neue Gebäude: <strong>{diff.topPlayer.name}</strong> (
                  {signed(diff.topPlayer.buildings)})
                </p>
              )}
            </>
          ) : (
            <p className="text-fg-dim">
              {saves.length < 2
                ? "Es liegt erst ein Spielstand vor. Nach der nächsten Sitzung und dem nächsten Upload erscheint hier der Vergleich."
                : "Für den Vergleich fehlen Statistikdaten in einem der beiden neuesten Stände."}
            </p>
          )}
        </div>
      </WidgetPanel>
      <WidgetPanel
        accent="blue"
        icon={Gauge}
        title="Spielfortschritt"
        titleId="hub-save-progress"
      >
        <div className="grid min-w-0 content-start gap-[var(--space-1)]">
          <dl className="m-0">
            <Row label="Weltraumaufzug, Phase" value={String(progress.phase)} />
            <Row
              label="Höchste HUB-Stufe"
              value={`Stufe ${progress.highestTier}`}
            />
            <Row
              label="Letzter Stand"
              value={saveDateTime.format(new Date(progress.savedAt))}
            />
            <Row
              label="Spielzeit"
              value={formatPlayTime(progress.playDurationSeconds)}
            />
          </dl>
          <div className="grid gap-1">
            <div className="flex justify-between text-sm">
              <span>HUB-Meilensteine</span>
              <span className="font-mono font-bold tabular-nums">
                {progress.milestones}/{progress.milestonesMax}
              </span>
            </div>
            <MeterBar
              value={progress.milestones}
              max={progress.milestonesMax}
              accent="blue"
              ariaLabel={`HUB-Meilensteine: ${progress.milestones} von ${progress.milestonesMax}`}
            />
          </div>
          <Link
            to="/spielstand"
            className="w-fit text-sm font-bold text-accent underline underline-offset-4"
          >
            Zum Spielstand
          </Link>
        </div>
      </WidgetPanel>
    </div>
  );
}
