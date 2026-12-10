import { type CapacityResult, PRODUCT_UNIT_LABELS } from "@ibso/shared";
import { Factory } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import {
  Badge,
  cn,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  StatGrid,
  StatItem,
} from "../../ui";
import { useCapacityQuery, useWerkeQuery } from "./api";
import { amount, StatusBadge } from "./capacity-view";

type CapacityProduct = CapacityResult["products"][number];

const CAPACITY_LINK = "/werke?ansicht=kapazitaet";
const FREE_LIMIT = 3;

export interface HubSummary {
  /** Überbuchte Produkte zuerst, dann Reserve-Eingriffe; jeweils knappste zuerst. */
  problems: CapacityProduct[];
  /** Die größten freien Kapazitäten, absteigend (wie „Frei, absteigend“). */
  largestFree: CapacityProduct[];
  power: CapacityResult["power"];
}

/** Leitet die Widget-Werte aus dem Ergebnis der Kapazitätsansicht ab (rein). */
export function summarizeCapacity(result: CapacityResult): HubSummary {
  const byName = (a: CapacityProduct, b: CapacityProduct) =>
    a.productName.localeCompare(b.productName, "de");
  const rank = (entry: CapacityProduct) =>
    entry.status === "ueberbucht" ? 0 : 1;
  return {
    problems: result.products
      .filter((entry) => entry.status !== "ok")
      .sort((a, b) => rank(a) - rank(b) || a.free - b.free || byName(a, b)),
    largestFree: result.products
      .filter((entry) => entry.free > 0)
      .sort((a, b) => b.free - a.free || byName(a, b))
      .slice(0, FREE_LIMIT),
    power: result.power,
  };
}

/** Kennzahl der Werke-Kachel: Anzahl der Werke in Betrieb. */
export function WerkeTileMetric() {
  const werke = useWerkeQuery({ status: "in_betrieb" });
  if (werke.isError) return <span>Kennzahl nicht verfügbar</span>;
  if (!werke.data) return <span>Wird geladen …</span>;
  return <span>{werke.data.length} in Betrieb</span>;
}

function ProblemList({ problems }: { problems: readonly CapacityProduct[] }) {
  if (problems.length === 0) {
    return (
      <p className="text-sm text-fg-dim" data-werke-hub-empty="">
        Keine Engpässe gemeldet.
      </p>
    );
  }
  return (
    <section aria-label="Engpässe" data-werke-hub-problems="">
      <ul className="divide-y divide-line-soft">
        {problems.map((entry) => (
          <li
            key={entry.product}
            data-status={entry.status}
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-l-[length:var(--stripe)] px-2 py-2",
              entry.status === "ueberbucht"
                ? "border-l-danger"
                : "border-l-warning",
            )}
          >
            <span className="min-w-0 wrap-anywhere font-bold">
              {entry.productName}
            </span>
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  "font-mono text-sm tabular-nums",
                  entry.status === "ueberbucht"
                    ? "text-danger"
                    : "text-warning",
                )}
              >
                {amount(entry.free)} frei
              </span>
              <StatusBadge status={entry.status} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FreeList({ entries }: { entries: readonly CapacityProduct[] }) {
  return (
    <section aria-label="Größte freie Kapazitäten" data-werke-hub-free="">
      <h3 className="mb-1 font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
        Größte freie Kapazitäten
      </h3>
      {entries.length === 0 ? (
        <p className="text-sm text-fg-dim">Keine freie Kapazität.</p>
      ) : (
        <ol className="divide-y divide-line-soft">
          {entries.map((entry) => (
            <li
              key={entry.product}
              className="flex items-center justify-between gap-3 px-2 py-2"
            >
              <span className="min-w-0 wrap-anywhere font-bold">
                {entry.productName}
              </span>
              <span className="font-mono text-sm tabular-nums text-fg-dim">
                {amount(entry.free)} {PRODUCT_UNIT_LABELS[entry.unit]}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Darstellung der abgeleiteten Werte; getrennt vom Laden, damit testbar. */
export function WerkeHubSummary({ summary }: { summary: HubSummary }) {
  const { power } = summary;
  return (
    <div className="space-y-4">
      <StatGrid columns={3} role="group" aria-label="Strombilanz">
        <StatItem
          variant="mono"
          label="Erzeugt"
          value={`${amount(power.generatedMw)} MW`}
          data-werke-hub-power="generated"
        />
        <StatItem
          variant="mono"
          label="Verbraucht"
          value={`${amount(power.consumedMw)} MW`}
          data-werke-hub-power="consumed"
        />
        <StatItem
          variant="mono"
          label={power.freeMw < 0 ? "Frei (Unterdeckung)" : "Frei"}
          value={
            <span className={cn(power.freeMw < 0 && "text-danger")}>
              {`${amount(power.freeMw)} MW`}
            </span>
          }
          data-werke-hub-power="free"
        />
      </StatGrid>
      <ProblemList problems={summary.problems} />
      <FreeList entries={summary.largestFree} />
    </div>
  );
}

/** Hub-Widget: Engpässe, größte freie Kapazitäten und Strombilanz der Werke. */
export function WerkeHubWidget() {
  const capacity = useCapacityQuery(false);
  const summary = useMemo(
    () => (capacity.data ? summarizeCapacity(capacity.data) : undefined),
    [capacity.data],
  );
  return (
    <Panel>
      <PanelHeader>
        <div className="flex items-center gap-2">
          <Factory
            className="h-5 w-5 text-accent"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <PanelTitle>Werksregister</PanelTitle>
        </div>
        {summary && summary.problems.length > 0 && (
          <Badge variant="withdrawn">{summary.problems.length} Meldungen</Badge>
        )}
      </PanelHeader>
      <div className="space-y-4">
        {capacity.isPending ? (
          <LoadingState label="Kapazität wird berechnet …" />
        ) : capacity.isError ? (
          <ErrorState
            title="Kapazität nicht erreichbar"
            message={capacity.error.message}
            onRetry={() => void capacity.refetch()}
          />
        ) : (
          summary && <WerkeHubSummary summary={summary} />
        )}
        <Link
          to={CAPACITY_LINK}
          className="inline-block min-h-11 font-bold underline underline-offset-2 hover:text-accent"
        >
          Zur Kapazitätsansicht
        </Link>
      </div>
    </Panel>
  );
}
