import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export type MeterBarAccent = "orange" | "blue" | "neutral";

export interface MeterBarProps extends ComponentPropsWithoutRef<"div"> {
  value: number;
  max: number;
  accent?: MeterBarAccent;
  ariaLabel?: string;
}

const fillClasses: Record<MeterBarAccent, string> = {
  orange: "fill-orange",
  blue: "fill-blue",
  neutral: "fill-fg-faint",
};

export function MeterBar({
  value,
  max,
  accent = "orange",
  ariaLabel,
  className,
  ...props
}: MeterBarProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(value, safeMax));
  const widthPct = Math.round((clamped / safeMax) * 1000) / 10;

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-label={ariaLabel}
      className={cn("min-w-0", className)}
      {...props}
    >
      <svg
        viewBox="0 0 100 16"
        preserveAspectRatio="none"
        className="block h-[var(--space-2)] w-full border-[length:var(--border-thin)] border-line-soft bg-surface-2"
        aria-hidden="true"
      >
        {widthPct > 0 && (
          <rect
            x="0"
            y="0"
            width={widthPct}
            height="16"
            className={fillClasses[accent]}
          />
        )}
      </svg>
    </div>
  );
}
