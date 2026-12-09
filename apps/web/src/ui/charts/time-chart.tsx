import { cn } from "../cn";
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

export interface TimeChartMarker {
  /** Index des Punktes, an dem der Wechsel sichtbar wird. */
  index: number;
  label: string;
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
  markers?: ReadonlyArray<TimeChartMarker>;
  selectedId?: string | number;
  /** Klick oder Enter auf einen Messpunkt. */
  onSelect?: (id: string | number) => void;
  summary?: string;
  className?: string;
}

const WIDTH = 300;
const HEIGHT = 110;
const PAD = 8;

/**
 * Linien- oder gestapeltes Flächendiagramm über der Zeit. Jeder Messpunkt ist ein
 * Knopf (Zeiger, Tab, Enter); Rückgänge werden als gestrichelte, hohle Marken
 * gezeigt statt geglättet. Die Tabellenansicht kommt vom Rahmen.
 */
export function TimeChart({
  title,
  points,
  series,
  stacked = false,
  step = false,
  unit = "Anzahl",
  markers = [],
  selectedId,
  onSelect,
  summary,
  className,
}: TimeChartProps) {
  const uid = useChartUid();
  const legend = useHighlight();
  const pointer = useHighlight();

  const tones = series.map((entry, index) => entry.tone ?? index);
  const valueAt = (s: number, i: number) => series[s]?.values[i] ?? 0;
  const totalAt = (i: number) =>
    stacked
      ? series.reduce((total, _, s) => total + valueAt(s, i), 0)
      : valueAt(0, i);
  const scale = Math.max(
    1,
    ...points.flatMap((_, i) =>
      stacked ? [totalAt(i)] : series.map((_, s) => valueAt(s, i)),
    ),
  );
  const first = points[0]?.time ?? 0;
  const span = Math.max(0, (points.at(-1)?.time ?? 0) - first);
  const x = (i: number) =>
    span === 0
      ? WIDTH / 2
      : PAD + (((points[i]?.time ?? 0) - first) / span) * (WIDTH - 2 * PAD);
  const y = (value: number) =>
    HEIGHT - PAD - (value / scale) * (HEIGHT - 2 * PAD);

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
        <div className="flex justify-between gap-[var(--space-1)] font-mono text-xs tabular-nums text-fg-dim">
          <span>
            0 bis {formatNumber(scale)} {unit}
          </span>
          {onSelect && (
            <span className="text-right">
              Messpunkt anklicken: Stand zeigen
            </span>
          )}
        </div>
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="block h-auto w-full border-[length:var(--border-thin)] border-line-soft bg-surface-2"
          focusable="false"
        >
          <title>{title}</title>
          <defs>
            {tones.map((tone) => (
              <PatternDef key={String(tone)} uid={uid} tone={tone} />
            ))}
          </defs>
          <line
            x1={0}
            x2={WIDTH}
            y1={y(0)}
            y2={y(0)}
            className="stroke-line-soft"
            strokeWidth={0.5}
          />
          {markers.map((marker) => (
            <line
              key={`${marker.index}-${marker.label}`}
              x1={x(marker.index)}
              x2={x(marker.index)}
              y1={0}
              y2={HEIGHT}
              className="stroke-fg-dim"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          ))}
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
                    strokeWidth={0.8}
                  />
                ))
              : series.map((entry, s) => {
                  const tone = tones[s] ?? 0;
                  return (
                    <path
                      key={entry.id}
                      d={line(entry.values)}
                      fill="none"
                      strokeWidth={activeSeries === entry.id ? 3 : 1.8}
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
            {(stacked ? [series.length - 1] : [...series.keys()]).flatMap((s) =>
              points.map((_, i) =>
                i > 0 && (tops[s]?.[i] ?? 0) < (tops[s]?.[i - 1] ?? 0) ? (
                  <path
                    key={`${series[s]?.id}-${points[i]?.id}`}
                    d={line(tops[s] ?? [], i - 1, i + 1)}
                    fill="none"
                    strokeWidth={2.4}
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
              points.length > 1 ? (WIDTH - 2 * PAD) / (points.length - 1) : 40;
            const width = Math.max(14, Math.min(slot, 40));
            return (
              <g
                key={point.id}
                {...interactive}
                aria-current={selected ? "true" : undefined}
                className="cursor-pointer outline-none focus-visible:[&>rect]:stroke-blue"
              >
                <title>{pointLabel(i)}</title>
                <rect
                  x={x(i) - width / 2}
                  y={0}
                  width={width}
                  height={HEIGHT}
                  className="fill-transparent stroke-transparent"
                  strokeWidth={1.5}
                />
                {(selected || activePoint === i) && (
                  <line
                    x1={x(i)}
                    x2={x(i)}
                    y1={0}
                    y2={HEIGHT}
                    className="stroke-strong"
                    strokeWidth={selected ? 1.5 : 0.8}
                  />
                )}
                {(stacked ? [series.length - 1] : [...series.keys()]).map(
                  (s) => {
                    const hollow = dropped(i);
                    return (
                      <circle
                        key={s}
                        cx={x(i)}
                        cy={y(tops[s]?.[i] ?? 0)}
                        r={selected || activePoint === i ? 4 : 3}
                        strokeWidth={1.6}
                        className={cn(
                          hollow
                            ? "fill-surface stroke-danger"
                            : "fill-strong stroke-surface",
                        )}
                      />
                    );
                  },
                )}
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between gap-[var(--space-1)] font-mono text-xs tabular-nums text-fg-dim">
          <span>{points[0]?.label}</span>
          {points.length > 1 && (
            <span className="text-right">{points.at(-1)?.label}</span>
          )}
        </div>
      </div>
      {markers.length > 0 && (
        <ul className="grid gap-1 text-xs text-fg-dim" aria-label="Wechsel">
          {markers.map((marker) => (
            <li key={`${marker.index}-${marker.label}`}>
              <span className="font-bold text-fg">{marker.label}</span>
              {" · "}
              {points[marker.index]?.label}
            </li>
          ))}
        </ul>
      )}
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
      <ChartTooltip
        title={
          activePoint !== undefined
            ? points[activePoint]?.label
            : activeSeriesIndex >= 0
              ? series[activeSeriesIndex]?.label
              : undefined
        }
        value={
          activePoint !== undefined
            ? `${values(activePoint)}`
            : activeSeriesIndex >= 0
              ? formatNumber(valueAt(activeSeriesIndex, points.length - 1))
              : undefined
        }
        detail={
          activePoint !== undefined
            ? deltas(activePoint) &&
              `${deltas(activePoint)} zum Vorgänger${dropped(activePoint) ? " (gesunken)" : ""}`
            : activeSeriesIndex >= 0
              ? "letzter Wert"
              : undefined
        }
        swatch={
          activePoint === undefined &&
          activeSeriesIndex >= 0 && (
            <SeriesSwatch uid={uid} tone={tones[activeSeriesIndex] ?? 0} />
          )
        }
      />
    </ChartFrame>
  );
}
