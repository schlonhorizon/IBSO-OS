import type { ReactNode } from "react";
import { cn } from "../cn";

export interface ChartTooltipProps {
  /** Beschriftung des Elements; ohne Titel erscheint nichts. */
  title?: string;
  value?: string;
  detail?: string;
  swatch?: ReactNode;
  /** Lage im Diagramm (absolut) kommt vom Aufrufer, z. B. `right-0 top-full`. */
  className?: string;
}

/**
 * Schwebende Karte beim Zeigen: Sie liegt über dem Diagramm (absolut, ohne Platz im
 * Layout) und verschiebt deshalb nichts. Im Ruhezustand ist sie nicht vorhanden. Sie
 * ist `aria-hidden` und ohne Zeigerereignisse: Screenreader lesen das Element über
 * dessen eigenes aria-label.
 */
export function ChartTooltip({
  title,
  value,
  detail,
  swatch,
  className,
}: ChartTooltipProps) {
  if (!title) return null;
  return (
    <div
      aria-hidden="true"
      data-chart-tooltip=""
      className={cn(
        "pointer-events-none z-20 grid h-fit w-max max-w-64 min-w-0 gap-0.5 border-[length:var(--border-thin)] border-line bg-surface px-[var(--space-1)] py-1 text-sm fx-shadow-hard",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-[var(--space-1)] font-bold text-fg">
        {swatch}
        <span className="min-w-0 wrap-anywhere">{title}</span>
      </span>
      {value && (
        <span className="font-mono font-bold whitespace-pre-line text-fg tabular-nums">
          {value}
        </span>
      )}
      {detail && <span className="text-xs text-fg-dim">{detail}</span>}
    </div>
  );
}
