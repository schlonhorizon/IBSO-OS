import { cn } from "../cn";
import { ChartFrame } from "./chart-frame";
import {
  type ChartDatum,
  formatNumber,
  formatShare,
  summarize,
} from "./format";
import { Legend } from "./legend";
import { PatternDef, patternFill, SeriesSwatch } from "./palette";
import { ChartTooltip } from "./tooltip";
import { useChartUid, useHighlight } from "./use-highlight";

export interface DonutChartProps {
  title: string;
  data: ReadonlyArray<ChartDatum>;
  /** Text über der Gesamtzahl in der Mitte, z. B. „Gebäude“. */
  centerLabel: string;
  /** Einheit für Kurzfassung und Tabelle, z. B. „Gebäude“. */
  unit?: string;
  summary?: string;
  className?: string;
}

const CENTER = 100;
const OUTER = 92;
const INNER = 60;

function point(radius: number, angle: number) {
  return [
    CENTER + radius * Math.sin(angle),
    CENTER - radius * Math.cos(angle),
  ] as const;
}

/** Ringsegment als Pfad. Ein einzelnes Segment mit 100 % wird als zwei Halbringe gezeichnet. */
export function sectorPath(from: number, to: number) {
  const full = to - from >= Math.PI * 2 - 1e-6;
  const end = full ? from + Math.PI * 2 - 1e-4 : to;
  const [x1, y1] = point(OUTER, from);
  const [x2, y2] = point(OUTER, end);
  const [x3, y3] = point(INNER, end);
  const [x4, y4] = point(INNER, from);
  const large = end - from > Math.PI ? 1 : 0;
  return `M${x1} ${y1}A${OUTER} ${OUTER} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${INNER} ${INNER} 0 ${large} 0 ${x4} ${y4}Z`;
}

export function DonutChart({
  title,
  data,
  centerLabel,
  unit,
  summary,
  className,
}: DonutChartProps) {
  const uid = useChartUid();
  const highlight = useHighlight();
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const items = data.map((item, index) => ({
    ...item,
    tone: item.tone ?? index,
  }));
  let cursor = 0;
  const arcs = items
    .filter((item) => item.value > 0)
    .map((item) => {
      const from = cursor;
      cursor += (item.value / total) * Math.PI * 2;
      return { item, from, to: cursor };
    });
  const active = items.find((item) => item.id === highlight.active);

  return (
    <ChartFrame
      title={title}
      summary={summary ?? summarize(data, unit)}
      table={{
        columns: ["Eintrag", unit ?? "Wert", "Anteil"],
        rows: items.map((item) => [
          item.label,
          formatNumber(item.value),
          formatShare(item.value, total),
        ]),
      }}
      className={className}
    >
      <div className="grid min-w-0 items-center gap-[var(--space-2)] sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div className="relative mx-auto w-full max-w-52">
          <svg
            viewBox="0 0 200 200"
            className="block aspect-square w-full"
            focusable="false"
          >
            <title>{`${title}: ${formatNumber(total)} ${unit ?? centerLabel}`}</title>
            <defs>
              {items.map((item) => (
                <PatternDef key={item.id} uid={uid} tone={item.tone} />
              ))}
            </defs>
            <circle
              cx={CENTER}
              cy={CENTER}
              r={(OUTER + INNER) / 2}
              fill="none"
              strokeWidth={OUTER - INNER}
              className="stroke-surface-2"
            />
            <g className="chart-stagger">
              {arcs.map(({ item, from, to }) => (
                <g
                  key={item.id}
                  {...highlight.bind(
                    item.id,
                    `${item.label}: ${formatNumber(item.value)} (${formatShare(item.value, total)})`,
                  )}
                  className={cn(
                    "chart-pop cursor-pointer outline-none fx-transition data-[dim=true]:opacity-40 focus-visible:[&>path]:stroke-blue",
                  )}
                >
                  <title>{`${item.label}: ${formatNumber(item.value)}`}</title>
                  <path
                    d={sectorPath(from, to)}
                    fill={patternFill(uid, item.tone)}
                    strokeWidth={highlight.active === item.id ? 4 : 2}
                    className={
                      highlight.active === item.id
                        ? "stroke-strong"
                        : "stroke-surface"
                    }
                  />
                </g>
              ))}
            </g>
            <text
              x={CENTER}
              y={CENTER - 2}
              textAnchor="middle"
              fontSize="24"
              fontWeight="800"
              className="fill-fg font-mono"
            >
              {formatNumber(active ? active.value : total)}
            </text>
            <text
              x={CENTER}
              y={CENTER + 18}
              textAnchor="middle"
              fontSize="12"
              className="fill-fg-dim"
            >
              {active
                ? active.label.length > 14
                  ? `${active.label.slice(0, 13)}…`
                  : active.label
                : centerLabel}
            </text>
          </svg>
          <ChartTooltip
            className="absolute bottom-0 left-1/2 -translate-x-1/2"
            title={active?.label}
            value={active ? formatNumber(active.value) : undefined}
            detail={active ? formatShare(active.value, total) : undefined}
            swatch={
              active && <SeriesSwatch uid={uid} tone={active.tone ?? 0} />
            }
          />
        </div>
        <Legend uid={uid} items={items} highlight={highlight} />
      </div>
    </ChartFrame>
  );
}
