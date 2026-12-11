import { cn } from "../cn";
import { formatTick, niceScale, timeTicks } from "./axis";
import { ChartFrame } from "./chart-frame";
import { formatNumber, formatSigned } from "./format";
import { Legend } from "./legend";
import {
  type ChartTone,
  PatternDef,
  patternFill,
  SeriesSwatch,
  toneDash,
  toneStrokeClass,
} from "./palette";
import { ChartTooltip } from "./tooltip";
import { useChartUid, useHighlight } from "./use-highlight";
import { useMeasuredWidth } from "./use-measured-width";

export interface TimeChartPoint {
  id: string | number;
  /** Beschriftung (Datum) für Tooltip, Tabelle und Screenreader. */
  label: string;
  /** Zeitstempel in ms; bestimmt die Lage auf der Zeitachse. */
  time: number;
}

export interface TimeChartSeries {
  id: string;
  label: string;
  tone?: ChartTone;
  /** Ein Wert je Punkt, gleiche Reihenfolge wie `points`. */
  values: ReadonlyArray<number>;
}

export interface TimeChartProps {
  title: string;
  points: ReadonlyArray<TimeChartPoint>;
  series: ReadonlyArray<TimeChartSeries>;
  /** Gestapelte Flächen statt Linien. */
  stacked?: boolean;
  /** Stufenlinie (für Phase und Tier). */
  step?: boolean;
  unit?: string;
  selectedId?: string | number;
  /** Klick oder Enter auf einen Messpunkt. */
  onSelect?: (id: string | number) => void;
  summary?: string;
  className?: string;
}

/** Gemeinsame Höhe aller Zeitdiagramme in Pixeln. */
export const TIME_CHART_HEIGHT = 200;
/** Fest in Pixeln, unabhängig von der Breite. */
const POINT_RADIUS = 4;
const POINT_RADIUS_ACTIVE = 5;
const LINE_WIDTH = 2;
const LINE_WIDTH_ACTIVE = 3;
const TOP = 28;
const BOTTOM = 40;
const RIGHT = 16;
const INSET = 10;
const TICK = 4;
/** Zeichenbreite von IBM Plex Mono bei 12 px (0,6 em). */
const CHAR = 7.2;
const TIP_GAP = 12;
const TIP_MAX_WIDTH = 256;

/**
 * Linien- oder gestapeltes Flächendiagramm über der Zeit, gezeichnet in echten Pixeln:
 * Die Breite wird gemessen, die Höhe ist für alle Zeitdiagramme gleich, Punkte und
 * Linien behalten ihre Größe. Jeder Messpunkt ist ein Knopf (Zeiger, Tab, Enter);
 * Rückgänge werden als rote, hohle Marken gezeigt statt geglättet. Die Tabellenansicht
 * kommt vom Rahmen.
 */
export function TimeChart({
  title,
  points,
  series,
  stacked = false,
  step = false,
  unit = "Anzahl",
  selectedId,
  onSelect,
  summary,
  className,
}: TimeChartProps) {
  const uid = useChartUid();
  const legend = useHighlight();
  const pointer = useHighlight();
  const [frame, width] = useMeasuredWidth<HTMLDivElement>();

  const tones = series.map((entry, index) => entry.tone ?? index);
  const valueAt = (s: number, i: number) => series[s]?.values[i] ?? 0;
  const totalAt = (i: number) =>
    stacked
      ? series.reduce((total, _, s) => total + valueAt(s, i), 0)
      : valueAt(0, i);
  const peak = Math.max(
    0,
    ...points.flatMap((_, i) =>
      stacked ? [totalAt(i)] : series.map((_, s) => valueAt(s, i)),
    ),
  );
  const yScale = niceScale(peak);
  const yLabels = yScale.ticks.map((tick) => formatNumber(tick));

  // Plotfläche in Pixeln.
  const left = Math.ceil(Math.max(...yLabels.map((l) => l.length)) * CHAR) + 20;
  const right = width - RIGHT;
  const plotWidth = Math.max(40, right - left);
  const bottom = TIME_CHART_HEIGHT - BOTTOM;
  const plotHeight = bottom - TOP;

  const first = points[0]?.time ?? 0;
  const last = points.at(-1)?.time ?? first;
  const span = Math.max(0, last - first);
  const xOfTime = (time: number) =>
    span === 0
      ? left + plotWidth / 2
      : left + INSET + ((time - first) / span) * (plotWidth - 2 * INSET);
  const x = (i: number) => xOfTime(points[i]?.time ?? first);
  const y = (value: number) => bottom - (value / yScale.max) * plotHeight;

  const xTicks = timeTicks(first, last, {
    minCount: Math.min(4, Math.max(2, Math.floor(plotWidth / 58))),
    maxCount: Math.min(6, Math.max(2, Math.floor(plotWidth / 58))),
  });
  const withYear = span > 300 * 24 * 3_600_000;
  const tickLabel = (time: number) =>
    formatTick(time, { withTime: xTicks.withTime, withYear });

  // Obere Kante je Serie (bei Stapel kumuliert).
  const tops = series.map((_, s) =>
    points.map((_, i) =>
      stacked
        ? series.slice(0, s + 1).reduce((t, _, k) => t + valueAt(k, i), 0)
        : valueAt(s, i),
    ),
  );
  const line = (
    values: ReadonlyArray<number>,
    from = 0,
    to = values.length,
  ) => {
    const parts: string[] = [];
    for (let i = from; i < to; i += 1) {
      const value = values[i] ?? 0;
      if (i === from) parts.push(`M${x(i)} ${y(value)}`);
      else {
        if (step) parts.push(`L${x(i)} ${y(values[i - 1] ?? 0)}`);
        parts.push(`L${x(i)} ${y(value)}`);
      }
    }
    return parts.join("");
  };
  const area = (s: number) => {
    const upper = tops[s] ?? [];
    const lower = s === 0 ? points.map(() => 0) : (tops[s - 1] ?? []);
    const back = [...lower.keys()]
      .reverse()
      .map((i) => `L${x(i)} ${y(lower[i] ?? 0)}`)
      .join("");
    return `${line(upper)}${back}Z`;
  };

  const activeSeries = legend.active?.startsWith("leg|")
    ? legend.active.slice(4)
    : null;
  const activePoint = pointer.active?.startsWith("pt|")
    ? Number(pointer.active.slice(3))
    : undefined;
  const activeSeriesIndex = series.findIndex((s) => s.id === activeSeries);

  /** Veränderung gegenüber dem Vorgängerpunkt je Serie (Text). */
  const deltas = (i: number) =>
    i === 0
      ? undefined
      : stacked || series.length === 1
        ? formatSigned(totalAt(i) - totalAt(i - 1))
        : series
            .map((_, s) => formatSigned(valueAt(s, i) - valueAt(s, i - 1)))
            .join(" · ");
  const values = (i: number) =>
    stacked || series.length === 1
      ? formatNumber(totalAt(i))
      : series.map((_, s) => formatNumber(valueAt(s, i))).join(" · ");
  const dropped = (i: number) =>
    i > 0 &&
    (stacked
      ? totalAt(i) < totalAt(i - 1)
      : series.some((_, s) => valueAt(s, i) < valueAt(s, i - 1)));

  const pointLabel = (i: number) =>
    `${points[i]?.label}: ${values(i)} ${unit}${i > 0 ? `, Änderung ${deltas(i)}${dropped(i) ? ", gesunken" : ""}` : ""}${onSelect ? ". Zeigt diesen Stand." : ""}`;

  // Inhalt der schwebenden Karte: ein Messpunkt oder (über die Legende) eine Serie.
  const tip =
    activePoint !== undefined
      ? {
          title: points[activePoint]?.label,
          value:
            series.length === 1
              ? `${values(activePoint)} ${unit}`
              : [
                  ...series.map(
                    (entry, s) =>
                      `${entry.label} ${formatNumber(valueAt(s, activePoint))}`,
                  ),
                  ...(stacked ? [`Gesamt ${values(activePoint)}`] : []),
                ].join("\n"),
          detail:
            deltas(activePoint) &&
            `${deltas(activePoint)} zum Vorgänger${dropped(activePoint) ? " (gesunken)" : ""}`,
          swatch: undefined,
        }
      : activeSeriesIndex >= 0
        ? {
            title: series[activeSeriesIndex]?.label,
            value: `${formatNumber(valueAt(activeSeriesIndex, points.length - 1))} ${unit}`,
            detail: "letzter Wert",
            swatch: (
              <SeriesSwatch uid={uid} tone={tones[activeSeriesIndex] ?? 0} />
            ),
          }
        : undefined;
  const tipLines = (tip?.value ?? "").split("\n");
  const tipWidth = tip
    ? Math.min(
        TIP_MAX_WIDTH,
        Math.max(
          (tip.title?.length ?? 0) * 8 + (tip.swatch ? 24 : 0),
          ...tipLines.map((text) => text.length * 8.6),
          (tip.detail?.length ?? 0) * 6.8,
        ) + 20,
      )
    : 0;
  const tipHeight = tip
    ? 12 +
      22 +
      tipLines.length * 22 +
      (tip.detail ? 18 : 0) +
      (tip.swatch ? 4 : 0)
    : 0;
  const anchorX = activePoint === undefined ? undefined : x(activePoint);
  const anchorY =
    activePoint === undefined
      ? undefined
      : Math.min(
          ...(stacked ? [series.length - 1] : [...series.keys()]).map((s) =>
            y(tops[s]?.[activePoint] ?? 0),
          ),
        );
  const tipX = tip
    ? anchorX === undefined
      ? right - tipWidth
      : anchorX + TIP_GAP + tipWidth <= width - 4
        ? anchorX + TIP_GAP
        : Math.max(4, anchorX - TIP_GAP - tipWidth)
    : 0;
  const tipY = tip
    ? anchorY === undefined || anchorY > TOP + plotHeight / 2
      ? TOP + 4
      : Math.max(4, bottom - tipHeight - 4)
    : 0;

  return (
    <ChartFrame
      title={title}
      summary={
        summary ??
        `${points.length} Messpunkte von ${points[0]?.label} bis ${points.at(-1)?.label}. Letzter Wert ${values(points.length - 1)} ${unit}.`
      }
      table={{
        columns: [
          "Messpunkt",
          ...series.map((entry) => entry.label),
          ...(stacked ? ["Gesamt"] : []),
          "Änderung",
        ],
        rows: points.map((point, i) => [
          point.label,
          ...series.map((_, s) => formatNumber(valueAt(s, i))),
          ...(stacked ? [formatNumber(totalAt(i))] : []),
          i === 0 ? "–" : `${deltas(i)}${dropped(i) ? " ▼" : ""}`,
        ]),
      }}
      className={className}
    >
      <div className="grid min-w-0 gap-1">
        {onSelect && (
          <p className="text-right font-mono text-xs tabular-nums text-fg-dim">
            Messpunkt anklicken: Stand zeigen
          </p>
        )}
        <div
          ref={frame}
          className="w-full min-w-0 overflow-hidden border-[length:var(--border-thin)] border-line-soft bg-surface-2 leading-none"
        >
          <svg
            width={width}
            height={TIME_CHART_HEIGHT}
            viewBox={`0 0 ${width} ${TIME_CHART_HEIGHT}`}
            className="block"
            focusable="false"
          >
            <title>{title}</title>
            <defs>
              {tones.map((tone) => (
                <PatternDef key={String(tone)} uid={uid} tone={tone} />
              ))}
            </defs>
            <g
              aria-hidden
              className="fill-fg-dim font-mono text-xs tabular-nums"
              data-axis="y"
            >
              <text x={4} y={14}>
                {unit}
              </text>
              {yScale.ticks.map((tick, index) => (
                <g key={tick}>
                  <line
                    x1={left}
                    x2={right}
                    y1={y(tick)}
                    y2={y(tick)}
                    className={
                      tick === 0
                        ? "stroke-fg-faint"
                        : "stroke-fg-faint opacity-40"
                    }
                    strokeWidth={1}
                  />
                  <text
                    x={left - 8}
                    y={y(tick)}
                    dy="0.35em"
                    textAnchor="end"
                    data-tick="y"
                  >
                    {yLabels[index]}
                  </text>
                </g>
              ))}
            </g>
            <g
              aria-hidden
              className="fill-fg-dim font-mono text-xs tabular-nums"
              data-axis="x"
            >
              {xTicks.ticks.map((time) => {
                const tx = xOfTime(time);
                const [day, hour] = tickLabel(time).split(" ");
                const half =
                  (Math.max(day?.length ?? 0, hour?.length ?? 0) * CHAR) / 2;
                const anchor =
                  tx - half < 2
                    ? "start"
                    : tx + half > width - 2
                      ? "end"
                      : "middle";
                return (
                  <g key={time}>
                    <line
                      x1={tx}
                      x2={tx}
                      y1={bottom}
                      y2={bottom + TICK}
                      className="stroke-fg-faint"
                      strokeWidth={1}
                    />
                    <text
                      x={tx}
                      y={bottom + TICK + 14}
                      textAnchor={anchor}
                      data-tick="x"
                    >
                      {day}
                    </text>
                    {hour && (
                      <text
                        x={tx}
                        y={bottom + TICK + 28}
                        textAnchor={anchor}
                        data-tick="x"
                      >
                        {hour}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
            <g>
              {stacked
                ? [...series.keys()].map((s) => (
                    <path
                      key={series[s]?.id}
                      d={area(s)}
                      fill={patternFill(uid, tones[s] ?? 0)}
                      fillOpacity={
                        activeSeries && activeSeries !== series[s]?.id ? 0.3 : 1
                      }
                      className="stroke-surface"
                      strokeWidth={1}
                    />
                  ))
                : series.map((entry, s) => {
                    const tone = tones[s] ?? 0;
                    return (
                      <path
                        key={entry.id}
                        d={line(entry.values)}
                        fill="none"
                        strokeWidth={
                          activeSeries === entry.id
                            ? LINE_WIDTH_ACTIVE
                            : LINE_WIDTH
                        }
                        strokeDasharray={toneDash(tone)}
                        strokeLinejoin="round"
                        opacity={
                          activeSeries && activeSeries !== entry.id ? 0.3 : 1
                        }
                        className={toneStrokeClass(tone)}
                      />
                    );
                  })}
              {/* Rückgänge: durchgezogene Warnlinie über dem Abschnitt, nicht geglättet. */}
              {(stacked ? [series.length - 1] : [...series.keys()]).flatMap(
                (s) =>
                  points.map((_, i) =>
                    i > 0 && (tops[s]?.[i] ?? 0) < (tops[s]?.[i - 1] ?? 0) ? (
                      <path
                        key={`${series[s]?.id}-${points[i]?.id}`}
                        d={line(tops[s] ?? [], i - 1, i + 1)}
                        fill="none"
                        strokeWidth={LINE_WIDTH}
                        className="stroke-danger"
                      />
                    ) : null,
                  ),
              )}
            </g>
            {points.map((point, i) => {
              const id = `pt|${i}`;
              const bound = pointer.bind(id, pointLabel(i));
              const interactive = {
                ...bound,
                "aria-pressed": undefined,
                onClick: () => onSelect?.(point.id),
                onKeyDown: (event: { key: string; preventDefault(): void }) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect?.(point.id);
                  }
                },
              };
              const selected =
                selectedId !== undefined && point.id === selectedId;
              const slot =
                points.length > 1
                  ? (plotWidth - 2 * INSET) / (points.length - 1)
                  : 40;
              const hit = Math.max(14, Math.min(slot, 40));
              return (
                <g
                  key={point.id}
                  {...interactive}
                  aria-current={selected ? "true" : undefined}
                  className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-blue"
                >
                  <title>{pointLabel(i)}</title>
                  <rect
                    x={x(i) - hit / 2}
                    y={0}
                    width={hit}
                    height={TIME_CHART_HEIGHT}
                    className="fill-transparent stroke-transparent"
                    strokeWidth={2}
                  />
                  {(selected || activePoint === i) && (
                    <line
                      x1={x(i)}
                      x2={x(i)}
                      y1={TOP}
                      y2={bottom}
                      className="stroke-strong"
                      strokeWidth={selected ? 2 : 1}
                    />
                  )}
                  {(stacked ? [series.length - 1] : [...series.keys()]).map(
                    (s) => (
                      <circle
                        key={s}
                        cx={x(i)}
                        cy={y(tops[s]?.[i] ?? 0)}
                        r={
                          selected || activePoint === i
                            ? POINT_RADIUS_ACTIVE
                            : POINT_RADIUS
                        }
                        strokeWidth={2}
                        className={cn(
                          dropped(i)
                            ? "fill-surface stroke-danger"
                            : "fill-strong stroke-surface",
                        )}
                      />
                    ),
                  )}
                </g>
              );
            })}
            {tip && (
              <foreignObject
                x={tipX}
                y={tipY}
                width={tipWidth}
                height={tipHeight}
                className="pointer-events-none overflow-visible"
              >
                <ChartTooltip
                  title={tip.title}
                  value={tip.value}
                  detail={tip.detail}
                  swatch={tip.swatch}
                />
              </foreignObject>
            )}
          </svg>
        </div>
      </div>
      {series.length > 1 && (
        <Legend
          uid={uid}
          items={series.map((entry, s) => ({
            id: entry.id,
            label: entry.label,
            value: valueAt(s, points.length - 1),
            tone: tones[s] ?? 0,
          }))}
          idOf={(item) => `leg|${item.id}`}
          highlight={legend}
        />
      )}
    </ChartFrame>
  );
}
