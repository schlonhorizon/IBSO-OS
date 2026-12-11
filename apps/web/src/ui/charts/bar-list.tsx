import { cn } from "../cn";
import { ChartFrame } from "./chart-frame";
import {
  type ChartDatum,
  formatNumber,
  formatShare,
  summarize,
} from "./format";
import { SeriesSwatch, toneFillClass } from "./palette";
import { ChartTooltip } from "./tooltip";
import { useChartUid, useHighlight } from "./use-highlight";

export interface BarListProps {
  title: string;
  data: ReadonlyArray<ChartDatum>;
  unit?: string;
  /** Skala; Standard ist der größte Wert. */
  max?: number;
  summary?: string;
  className?: string;
}

/** Waagerechte Balken, je Zeile Beschriftung, Balken und genaue Zahl. */
export function BarList({
  title,
  data,
  unit,
  max,
  summary,
  className,
}: BarListProps) {
  const uid = useChartUid();
  const highlight = useHighlight();
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const scale = Math.max(1, max ?? Math.max(0, ...data.map((d) => d.value)));
  const items = data.map((item) => ({
    ...item,
    tone: item.tone ?? 0,
  }));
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
      <ul className="chart-stagger grid min-w-0 gap-1">
        {items.map((item) => {
          const width = Math.min(100, (item.value / scale) * 100);
          return (
            <li
              key={item.id}
              className={cn(
                "chart-pop relative min-w-0",
                active?.id === item.id && "z-20",
              )}
            >
              <div
                {...highlight.bind(
                  item.id,
                  `${item.label}: ${formatNumber(item.value)}`,
                )}
                className={cn(
                  "grid min-w-0 cursor-pointer items-center gap-x-[var(--space-1)] px-1 py-1 outline-none fx-transition-fast hover:bg-hover focus-visible:ring-2 focus-visible:ring-blue data-[active=true]:bg-hover data-[dim=true]:opacity-50 aria-pressed:bg-surface-2",
                  "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(7rem,12rem)_minmax(0,1fr)_minmax(3.5rem,auto)]",
                )}
              >
                <span className="wrap-anywhere text-sm text-fg">
                  {item.label}
                </span>
                <span className="text-right font-mono text-sm font-bold tabular-nums text-fg sm:order-3">
                  {formatNumber(item.value)}
                </span>
                <svg
                  viewBox="0 0 100 10"
                  preserveAspectRatio="none"
                  className="col-span-2 block h-3 w-full border-[length:var(--border-thin)] border-line-soft bg-surface-2 sm:order-2 sm:col-span-1"
                  aria-hidden="true"
                  focusable="false"
                >
                  <title>{`${item.label}: ${formatNumber(item.value)}`}</title>
                  {width > 0 && (
                    <rect
                      x="0"
                      y="0"
                      width={width}
                      height="10"
                      className={cn("chart-grow-x", toneFillClass(item.tone))}
                    />
                  )}
                </svg>
              </div>
              {active?.id === item.id && (
                <ChartTooltip
                  className="absolute top-full right-1"
                  title={active.label}
                  value={formatNumber(active.value)}
                  detail={formatShare(active.value, total)}
                  swatch={<SeriesSwatch uid={uid} tone={active.tone} />}
                />
              )}
            </li>
          );
        })}
      </ul>
    </ChartFrame>
  );
}
