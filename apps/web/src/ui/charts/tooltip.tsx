import type { ReactNode } from "react";
import { cn } from "../cn";

export interface ChartTooltipProps {
  /** Beschriftung des Elements; ohne Wert erscheint der Hinweistext. */
  title?: string;
  value?: string;
  detail?: string;
  swatch?: ReactNode;
  className?: string;
}

/**
 * Tooltip als feste Anzeigezeile: Sie behält immer ihre Höhe, damit beim Überfahren
 * nichts springt. Sie ist `aria-hidden`: Screenreader lesen das fokussierte Element
 * über dessen eigenes aria-label.
 */
export function ChartTooltip({
  title,
  value,
  detail,
  swatch,
  className,
}: ChartTooltipProps) {
  return (
    <div
      aria-hidden="true"
      data-chart-tooltip=""
      className={cn(
        "flex min-h-14 min-w-0 items-center gap-[var(--space-1)] border-[length:var(--border-thin)] border-line-soft bg-surface-2 px-[var(--space-1)] py-1 text-sm",
        title && "fx-shadow-hard",
        className,
      )}
    >
      {title ? (
        <>
          {swatch}
          <span className="min-w-0 flex-1 wrap-anywhere font-bold text-fg">
            {title}
          </span>
          <span className="shrink-0 text-right font-mono font-bold text-fg tabular-nums">
            {value}
            {detail && (
              <span className="block text-xs font-medium text-fg-dim">
                {detail}
              </span>
            )}
          </span>
        </>
      ) : (
        <span className="text-fg-dim">
          Mit Zeiger oder Tab auf ein Element zeigen, um die genauen Zahlen zu
          sehen. Klick hält die Hervorhebung fest.
        </span>
      )}
    </div>
  );
}
