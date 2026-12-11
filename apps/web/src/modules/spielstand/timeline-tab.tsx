import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { saveDateTime } from "../../core/savegame/format";
import {
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Panel,
  PanelTitle,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import { TimeChart } from "../../ui/charts";
import { archiveKey, fetchSave } from "./api";
import { TOTALS } from "./derive";
import type { ArchiveSummary } from "./save-status";
import {
  buildTimeline,
  type Interval,
  intervals,
  type Metric,
  signed,
  type TimelineData,
  UNASSIGNED_KEY,
} from "./timeline";

const METRICS = [
  { value: "buildings", label: "Gebäude gesamt", unit: "Gebäude" },
  { value: "built", label: "Gebaut und abgerissen", unit: "Gebäude" },
  { value: "sink", label: "Sink-Punkte gesamt", unit: "Punkte" },
  {
    value: "milestones",
    label: `HUB-Meilensteine (von ${TOTALS.milestones})`,
    unit: "Meilensteine",
  },
  { value: "mam", label: "MAM-Knoten", unit: "Knoten" },
  { value: "machines", label: "Maschinen", unit: "Maschinen" },
] as const satisfies ReadonlyArray<{
  value: Metric;
  label: string;
  unit: string;
}>;
type MetricValue = (typeof METRICS)[number]["value"];

const RANGES = [
  { value: "all", label: "Alle", count: Number.POSITIVE_INFINITY },
  { value: "10", label: "Letzte 10", count: 10 },
  { value: "5", label: "Letzte 5", count: 5 },
] as const;
type RangeValue = (typeof RANGES)[number]["value"];

const stamp = (savedAt: string) => saveDateTime.format(new Date(savedAt));

/** Freundlicher Hinweis, solange der Verlauf noch keine zwei Messpunkte hat. */
function NotEnough({ count }: { count: number }) {
  return (
    <EmptyState
      title="Ab zwei Spielständen verfügbar"
      description={
        count < 2
          ? `Im Archiv liegt ${count === 1 ? "ein Spielstand" : "noch kein Spielstand"}. Jeder weitere Upload nach einer Sitzung wird ein Messpunkt für den Zeitverlauf.`
          : "Zu wenige Spielstände enthalten Statistikdaten. Lade einen neuen Stand hoch, dann entsteht der Verlauf."
      }
    />
  );
}

function Growth({
  data,
  list,
}: {
  data: TimelineData;
  list: ReadonlyArray<Interval>;
}) {
  const [picked, setPicked] = useState<string>();
  const current =
    list.find((item) => String(item.to.id) === picked) ?? list.at(-1);
  if (!current) return null;
  const nameOf = (key: string) =>
    key === UNASSIGNED_KEY ? "ohne Zuordnung" : (data.names[key] ?? key);
  const rows = Object.entries(current.players)
    .map(([key, delta]) => ({ key, delta }))
    .sort((a, b) => b.delta - a.delta);
  const most = rows.find((row) => row.key !== UNASSIGNED_KEY && row.delta > 0);
  const max = Math.max(1, ...rows.map((row) => Math.abs(row.delta)));

  return (
    <Panel className="grid min-w-0 content-start gap-[var(--space-2)] p-[var(--space-2)]">
      <PanelTitle>Zuwachs je Zeitraum</PanelTitle>
      <Field label="Zeitraum zwischen zwei Ständen" htmlFor="growth-interval">
        <Select value={String(current.to.id)} onValueChange={setPicked}>
          <SelectTrigger id="growth-interval">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...list].reverse().map((item) => (
              <SelectItem key={item.to.id} value={String(item.to.id)}>
                {stamp(item.from.savedAt)} bis {stamp(item.to.savedAt)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <p className="text-sm" role="status">
        {most
          ? `Am meisten gebaut: ${nameOf(most.key)} (${signed(most.delta)} Gebäude).`
          : "In diesem Zeitraum hat niemand mehr Gebäude als zuvor."}{" "}
        <span className="text-fg-dim">
          Gesamt {signed(current.total)} Gebäude.
        </span>
      </p>
      <ul className="grid gap-[var(--space-1)]">
        {rows.map((row) => (
          <li key={row.key} className="grid min-w-0 gap-1">
            <div className="flex min-w-0 items-baseline justify-between gap-[var(--space-1)] text-sm">
              <span className="wrap-anywhere font-bold">{nameOf(row.key)}</span>
              <span className="font-mono tabular-nums">
                {signed(row.delta)}
                {row.delta < 0 && (
                  <span className="text-danger"> gesunken</span>
                )}
              </span>
            </div>
            <svg
              viewBox="0 0 100 6"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
              className="block h-3 w-full border-[length:var(--border-thin)] border-line-soft bg-surface-2"
            >
              <rect
                width={(Math.abs(row.delta) / max) * 100}
                height={6}
                className={
                  row.delta < 0
                    ? "fill-danger stroke-danger opacity-60"
                    : "fill-orange"
                }
              />
            </svg>
          </li>
        ))}
      </ul>
      <div className="min-w-0 overflow-x-auto">
        <table
          className="w-full min-w-[22rem] text-left text-sm"
          aria-label="Zuwachs je Zeitraum und Spieler"
        >
          <thead>
            <tr className="text-xs uppercase tracking-[0.08em] text-fg-dim">
              <th scope="col" className="py-1">
                Bis
              </th>
              {data.playerKeys.map((key) => (
                <th key={key} scope="col" className="py-1 text-right">
                  {nameOf(key)}
                </th>
              ))}
              <th scope="col" className="py-1 text-right">
                Gesamt
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((item) => (
              <tr key={item.to.id} className="border-t border-line-soft">
                <th
                  scope="row"
                  className="py-1 pr-[var(--space-1)] font-normal"
                >
                  {stamp(item.to.savedAt)}
                </th>
                {data.playerKeys.map((key) => (
                  <td
                    key={key}
                    className="py-1 text-right font-mono tabular-nums"
                  >
                    {signed(item.players[key] ?? 0)}
                  </td>
                ))}
                <td className="py-1 text-right font-mono font-bold tabular-nums">
                  {signed(item.total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Zeitverlauf aus allen Archivständen: Gesamt, je Spieler, Zuwachs je Zeitraum. */
export function TimelineTab({
  saves,
}: {
  saves: ReadonlyArray<ArchiveSummary>;
}) {
  const navigate = useNavigate();
  const [metric, setMetric] = useState<MetricValue>("buildings");
  const [range, setRange] = useState<RangeValue>("all");
  const details = useQueries({
    queries: saves.map((save) => ({
      queryKey: [...archiveKey, String(save.id)],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchSave(String(save.id), signal),
    })),
  });

  if (saves.length < 2) return <NotEnough count={saves.length} />;
  const failed = details.find((query) => query.isError);
  if (failed?.error)
    return (
      <ErrorState
        message={failed.error.message}
        onRetry={() => void failed.refetch()}
      />
    );
  if (details.some((query) => query.isPending))
    return <LoadingState label="Verlauf wird berechnet …" />;

  const data = buildTimeline(details.flatMap((query) => query.data ?? []));
  if (data.points.length < 2) return <NotEnough count={data.points.length} />;

  const keep =
    RANGES.find((item) => item.value === range)?.count ??
    Number.POSITIVE_INFINITY;
  const points = data.points.slice(-keep);
  const chartPoints = points.map((point) => ({
    id: point.id,
    label: stamp(point.savedAt),
    time: point.time,
  }));
  const list = intervals(points);
  const select = (id: string | number) =>
    navigate(`/spielstand/${id}?tab=ueberblick`);
  const meta = METRICS.find((item) => item.value === metric) ?? METRICS[0];
  const nameOf = (key: string) =>
    key === UNASSIGNED_KEY ? "ohne Zuordnung" : (data.names[key] ?? key);
  const playerSeries = [...data.playerKeys, UNASSIGNED_KEY].map(
    (key, index) => ({
      id: key,
      label: nameOf(key),
      tone: key === UNASSIGNED_KEY ? ("neutral" as const) : index,
      values: points.map((point) => point.players[key] ?? 0),
    }),
  );
  const totalSeries =
    metric === "built"
      ? [
          {
            id: "built",
            label: "Gebaut (gesamt)",
            values: points.map((point) => point.built),
          },
          {
            id: "dismantled",
            label: "Abgerissen (gesamt)",
            values: points.map((point) => point.dismantled),
          },
        ]
      : [
          {
            id: metric,
            label: meta.label,
            values: points.map((point) => point[metric]),
          },
        ];
  const common = {
    points: chartPoints,
    onSelect: select,
  };

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <Panel className="grid min-w-0 gap-[var(--space-2)] p-[var(--space-2)] md:grid-cols-2 md:items-end">
        <Field label="Kennzahl" htmlFor="timeline-metric">
          <Select
            value={metric}
            onValueChange={(value) => setMetric(value as MetricValue)}
          >
            <SelectTrigger id="timeline-metric">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METRICS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid min-w-0 gap-1">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
            Zeitraum
          </span>
          <SegmentedControl
            ariaLabel="Zeitraum des Verlaufs"
            options={RANGES.map((item) => ({
              value: item.value,
              label: item.label,
              disabled: item.value !== "all" && data.points.length <= 2,
            }))}
            value={range}
            onValueChange={setRange}
          />
        </div>
        <p className="text-sm text-fg-dim md:col-span-2">
          {points.length} von {data.points.length} Messpunkten, je einer pro
          hochgeladenem Spielstand, nach Speicherzeitpunkt. Sinkende Werte (zum
          Beispiel durch Abriss) bleiben sichtbar: rot markiert und mit
          „gesunken“ beschriftet.
          {data.skipped > 0 &&
            ` ${data.skipped} Stand ohne Statistik fehlt im Verlauf.`}
        </p>
      </Panel>
      <div className="grid min-w-0 gap-[var(--space-3)] lg:grid-cols-2">
        <TimeChart
          {...common}
          title={`${meta.label} über die Zeit`}
          series={totalSeries}
          unit={meta.unit}
        />
        <TimeChart
          {...common}
          title="Phase und Tier"
          step
          unit="Stufe"
          series={[
            {
              id: "phase",
              label: "Phase",
              values: points.map((point) => point.phase),
            },
            {
              id: "tier",
              label: "HUB-Stufe (Tier)",
              values: points.map((point) => point.tier),
            },
          ]}
        />
      </div>
      <div className="grid min-w-0 gap-[var(--space-3)] lg:grid-cols-2">
        <TimeChart
          {...common}
          title="Gebäude je Spieler (gestapelt)"
          stacked
          unit="Gebäude"
          series={playerSeries}
        />
        <TimeChart
          {...common}
          title="Gebäude je Spieler (einzeln)"
          unit="Gebäude"
          series={playerSeries}
        />
      </div>
      <Growth
        key={points.at(0)?.id}
        data={{ ...data, playerKeys: [...data.playerKeys, UNASSIGNED_KEY] }}
        list={list}
      />
    </div>
  );
}
