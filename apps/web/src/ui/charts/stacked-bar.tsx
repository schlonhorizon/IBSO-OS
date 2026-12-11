import { cn } from "../cn";
import { ChartFrame } from "./chart-frame";
import { formatNumber, formatShare } from "./format";
import { Legend } from "./legend";
import {
  type ChartTone,
  PatternDef,
  patternFill,
  SeriesSwatch,
} from "./palette";
import { ChartTooltip } from "./tooltip";
import { useChartUid, useHighlight } from "./use-highlight";
import { useMeasuredWidth } from "./use-measured-width";

export interface StackedSegment {
  id: string;
  label: string;
  value: number;
  tone?: ChartTone;
}

export interface StackedRow {
  id: string;
  label: string;
  segments: ReadonlyArray<StackedSegment>;
}

export interface StackedBarProps {
  title: string;
  rows: ReadonlyArray<StackedRow>;
  unit?: string;
  summary?: string;
  className?: string;
}

/** Feste Balkenhöhe in Pixeln; die Breite wird gemessen. */
const HEIGHT = 24;

/**
 * Gestapelte Balken im Vergleich: Alle Zeilen teilen eine Skala (der längste Balken
 * entspricht der größten Zeilensumme). Die Legende gilt für alle Zeilen; ein Klick
 * darauf hebt die Serie in jeder Zeile hervor.
 */
export function StackedBar({
  title,
  rows,
  unit = "Anzahl",
  summary,
  className,
}: StackedBarProps) {
  const uid = useChartUid();
  const highlight = useHighlight();
  const [frame, outer] = useMeasuredWidth<HTMLUListElement>();
  // Innenmaß ohne den 1-px-Rand des SVG, damit 1 Einheit = 1 Pixel bleibt.
  const WIDTH = Math.max(40, outer - 2);

  // Serien in Reihenfolge des ersten Auftretens; Ton aus Segment oder Position.
  const series: { id: string; label: string; tone: ChartTone; sum: number }[] =
    [];
  for (const row of rows)
    for (const segment of row.segments) {
      const known = series.find((entry) => entry.id === segment.id);
      if (known) known.sum += segment.value;
      else
        series.push({
          id: segment.id,
          label: segment.label,
          tone: segment.tone ?? series.length,
          sum: segment.value,
        });
    }
  const sums = rows.map((row) =>
    row.segments.reduce((total, segment) => total + segment.value, 0),
  );
  const scale = Math.max(1, ...sums);

  // IDs: Segment `seg|<Zeile>|<Serie>`, Legende `leg|<Serie>`.
  const seriesOf = (id: string | null) => id?.split("|").at(-1) ?? null;
  const activeSeries = seriesOf(highlight.active);
  const activeParts = highlight.active?.split("|") ?? [];
  const activeRowIndex =
    activeParts[0] === "seg" ? Number(activeParts[1]) : undefined;
  const activeRow =
    activeRowIndex === undefined ? undefined : rows[activeRowIndex];
  const activeSegment = activeRow?.segments.find(
    (segment) => segment.id === activeSeries,
  );
  const activeEntry = series.find((entry) => entry.id === activeSeries);

  return (
    <ChartFrame
      title={title}
      summary={
        summary ??
        `${rows.length} Zeilen, ${series.length} Kategorien. ${rows
          .map((row, index) => `${row.label} ${formatNumber(sums[index] ?? 0)}`)
          .join(", ")}.`
      }
      table={{
        columns: ["Zeile", ...series.map((entry) => entry.label), "Gesamt"],
        rows: rows.map((row, index) => [
          row.label,
          ...series.map((entry) =>
            formatNumber(
              row.segments.find((s) => s.id === entry.id)?.value ?? 0,
            ),
          ),
          formatNumber(sums[index] ?? 0),
        ]),
      }}
      className={className}
    >
      <ul ref={frame} className="grid min-w-0 gap-[var(--space-1)]">
        {rows.map((row, rowIndex) => {
          let x = 0;
          const total = sums[rowIndex] ?? 0;
          return (
            <li
              key={row.id}
              className={cn(
                "relative grid min-w-0 gap-1",
                activeRowIndex === rowIndex && "z-20",
              )}
            >
              <div className="flex min-w-0 items-baseline justify-between gap-[var(--space-1)] text-sm">
                <span className="wrap-anywhere font-bold">{row.label}</span>
                <span className="font-mono tabular-nums text-fg-dim">
                  {formatNumber(total)} {unit}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                width={WIDTH + 2}
                height={HEIGHT + 2}
                className="block max-w-full border-[length:var(--border-thin)] border-line-soft bg-surface-2"
                focusable="false"
              >
                <title>{`${row.label}: ${formatNumber(total)} ${unit}`}</title>
                <defs>
                  {row.segments.map((segment) => (
                    <PatternDef
                      key={segment.id}
                      uid={uid}
                      tone={
                        series.find((entry) => entry.id === segment.id)?.tone ??
                        0
                      }
                    />
                  ))}
                </defs>
                <g className="chart-stagger">
                  {row.segments
                    .filter((segment) => segment.value > 0)
                    .map((segment) => {
                      const width = (segment.value / scale) * WIDTH;
                      const left = x;
                      x += width;
                      const tone =
                        series.find((entry) => entry.id === segment.id)?.tone ??
                        0;
                      const id = `seg|${rowIndex}|${segment.id}`;
                      const bound = highlight.bind(
                        id,
                        `${row.label}, ${segment.label}: ${formatNumber(segment.value)} (${formatShare(segment.value, total)})`,
                      );
                      const dim =
                        activeSeries !== null && activeSeries !== segment.id;
                      return (
                        <g
                          key={segment.id}
                          {...bound}
                          data-dim={dim ? "true" : undefined}
                          className="chart-grow-x cursor-pointer outline-none fx-transition data-[dim=true]:opacity-35 focus-visible:[&>rect]:stroke-blue"
                        >
                          <title>{`${row.label}, ${segment.label}: ${formatNumber(segment.value)}`}</title>
                          <rect
                            x={left}
                            y={0}
                            width={width}
                            height={HEIGHT}
                            fill={patternFill(uid, tone)}
                            strokeWidth={activeSeries === segment.id ? 2 : 1}
                            className={
                              activeSeries === segment.id
                                ? "stroke-strong"
                                : "stroke-surface"
                            }
                          />
                        </g>
                      );
                    })}
                </g>
              </svg>
              {activeSegment && activeRowIndex === rowIndex && (
                <ChartTooltip
                  className="absolute top-full right-0"
                  title={`${row.label} · ${activeSegment.label}`}
                  value={formatNumber(activeSegment.value)}
                  detail={formatShare(activeSegment.value, total)}
                  swatch={
                    activeEntry && (
                      <SeriesSwatch uid={uid} tone={activeEntry.tone} />
                    )
                  }
                />
              )}
            </li>
          );
        })}
      </ul>
      <div className="relative min-w-0">
        <Legend
          uid={uid}
          items={series.map((entry) => ({
            id: entry.id,
            label: entry.label,
            value: entry.sum,
            tone: entry.tone,
          }))}
          idOf={(item) => `leg|${item.id}`}
          highlight={highlight}
        />
        {activeEntry && !activeSegment && (
          <ChartTooltip
            className="absolute top-full right-0"
            title={`${activeEntry.label} (alle Zeilen)`}
            value={formatNumber(activeEntry.sum)}
            swatch={<SeriesSwatch uid={uid} tone={activeEntry.tone} />}
          />
        )}
      </div>
    </ChartFrame>
  );
}
