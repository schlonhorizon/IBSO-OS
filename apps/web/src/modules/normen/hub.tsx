import type { Norm } from "@ibso/shared";
import { ClipboardList } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
} from "../../ui";
import { useNormsQuery } from "./api";
import { formatDateDe, latestNorms, normOfTheDay } from "./utils";

/** Kennzahl der Normen-Kachel: Anzahl aller Normen. */
export function NormenTileMetric() {
  const norms = useNormsQuery();
  if (norms.isError) return <span>Kennzahl nicht verfügbar</span>;
  if (!norms.data) return <span>Wird geladen …</span>;
  const count = norms.data.length;
  return (
    <span>
      {count} {count === 1 ? "Norm" : "Normen"}
    </span>
  );
}

function NormLink({ norm }: { norm: Norm }) {
  return (
    <Link
      to={`/norm/${norm.id}`}
      className="flex min-w-0 flex-col gap-0.5 text-fg hover:text-link"
    >
      <span className="font-mono text-sm font-bold text-accent">
        {norm.ibsoId}
      </span>
      <span className="wrap-anywhere font-extrabold">{norm.title}</span>
    </Link>
  );
}

/** Hub-Widget: die fünf neuesten Normen und die Norm des Tages. */
export function NormenHubWidget() {
  const norms = useNormsQuery();
  const [today] = useState(() => new Date());
  const latest = useMemo(() => latestNorms(norms.data ?? []), [norms.data]);
  const ofTheDay = useMemo(
    () => normOfTheDay(norms.data ?? [], today),
    [norms.data, today],
  );

  return (
    <Panel accent="orange" className="h-full p-4 sm:p-6">
      <PanelHeader>
        <div className="flex items-center gap-2">
          <ClipboardList
            className="h-5 w-5 text-accent"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <PanelTitle>Normenregister</PanelTitle>
        </div>
      </PanelHeader>

      <div className="space-y-5">
        {norms.isPending ? (
          <LoadingState label="Normen werden geladen …" />
        ) : norms.isError ? (
          <ErrorState
            title="Normen nicht erreichbar"
            message={norms.error.message}
            onRetry={() => void norms.refetch()}
          />
        ) : latest.length === 0 ? (
          <EmptyState title="Noch keine Normen angelegt" />
        ) : (
          <>
            {ofTheDay && (
              <section
                aria-labelledby="normen-of-the-day"
                data-normen-of-the-day=""
                className="border-l-[length:var(--stripe)] border-l-orange bg-surface-2 px-3 py-2"
              >
                <h3
                  id="normen-of-the-day"
                  className="mb-1 font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint"
                >
                  Norm des Tages
                </h3>
                <NormLink norm={ofTheDay} />
              </section>
            )}
            <section aria-labelledby="normen-latest">
              <h3
                id="normen-latest"
                className="mb-1 font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint"
              >
                Neueste Normen
              </h3>
              <ol className="divide-y divide-line-soft" data-normen-latest="">
                {latest.map((norm) => (
                  <li
                    key={norm.id}
                    className="flex items-start justify-between gap-3 px-2 py-2"
                  >
                    <NormLink norm={norm} />
                    <time
                      dateTime={norm.createdAt}
                      className="shrink-0 font-mono text-xs tabular-nums text-fg-dim"
                    >
                      {formatDateDe(norm.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        <Button variant="primary" asChild>
          <Link to="/normen">Zur Normtafel</Link>
        </Button>
      </div>
    </Panel>
  );
}
