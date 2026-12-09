import { cn } from "../cn";
import { formatNumber } from "./format";
import { type ChartTone, SeriesSwatch } from "./palette";
import type { Highlight } from "./use-highlight";

export interface LegendItem {
  id: string;
  label: string;
  value?: number;
  tone: ChartTone;
}

export interface LegendProps {
  uid: string;
  items: ReadonlyArray<LegendItem>;
  highlight: Highlight;
  /** Eindeutiger Anteil des Highlight-Schlüssels, damit mehrere Legenden sich nicht stören. */
  idOf?: (item: LegendItem) => string;
  className?: string;
}

/** Legende aus echten Knöpfen: Hover und Fokus zeigen, Klick hebt hervor. */
export function Legend({
  uid,
  items,
  highlight,
  idOf,
  className,
}: LegendProps) {
  return (
    <ul
      className={cn("flex min-w-0 flex-wrap gap-[var(--space-1)]", className)}
    >
      {items.map((item) => {
        const id = idOf ? idOf(item) : item.id;
        const props = highlight.bind(
          id,
          `${item.label}${item.value === undefined ? "" : `: ${formatNumber(item.value)}`}`,
        );
        const { role: _role, onKeyDown: _key, ...rest } = props;
        return (
          <li key={item.id} className="min-w-0">
            <button
              type="button"
              {...rest}
              className="flex min-w-0 cursor-pointer items-center gap-2 border-[length:var(--border-thin)] border-line-soft bg-surface px-2 py-1 text-left text-xs text-fg fx-transition-fast hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue aria-pressed:border-line aria-pressed:bg-surface-2 aria-pressed:font-bold data-[dim=true]:opacity-60"
            >
              <SeriesSwatch uid={uid} tone={item.tone} />
              <span className="min-w-0 wrap-anywhere">{item.label}</span>
              {item.value !== undefined && (
                <span className="font-mono tabular-nums text-fg-dim">
                  {formatNumber(item.value)}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
