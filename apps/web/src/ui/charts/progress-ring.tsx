import { cn } from "../cn";
import { formatNumber } from "./format";
import { type ChartTone, toneFillClass } from "./palette";

export interface ProgressRingProps {
  label: string;
  value: number;
  max: number;
  /** Beschriftung der Zahlen, z. B. „Stufe“; erscheint als „value von max <unit>“. */
  unit?: string;
  /** Text in der Mitte; Standard ist der Prozentwert. */
  centerText?: string;
  tone?: ChartTone;
  className?: string;
}

const stroke: Record<string, string> = {};
function strokeClass(tone: ChartTone) {
  // Gleiche Token wie die Flächen, aber als Strichfarbe.
  const key = String(tone);
  stroke[key] ??= toneFillClass(tone).replace("fill-", "stroke-");
  return stroke[key];
}

/** Fortschrittsring: Zahlen stehen immer sichtbar daneben, der Ring ist nur die Zeichnung. */
export function ProgressRing({
  label,
  value,
  max,
  unit,
  centerText,
  tone = 0,
  className,
}: ProgressRingProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.max(0, Math.min(value, safeMax));
  const percent = Math.round((clamped / safeMax) * 100);
  const text = `${formatNumber(value)} von ${formatNumber(max)}${unit ? ` ${unit}` : ""}`;

  return (
    <figure
      className={cn(
        "m-0 grid min-w-0 justify-items-center gap-1 text-center",
        className,
      )}
    >
      <svg
        viewBox="0 0 120 120"
        role="progressbar"
        aria-label={`${label}: ${text} (${percent} %)`}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuetext={`${text}, ${percent} Prozent`}
        className="block size-32 outline-none focus-visible:ring-2 focus-visible:ring-blue"
      >
        <title>{`${label}: ${text}`}</title>
        <circle
          cx="60"
          cy="60"
          r="48"
          fill="none"
          strokeWidth="14"
          className="stroke-surface-2"
        />
        {clamped > 0 && (
          <circle
            cx="60"
            cy="60"
            r="48"
            fill="none"
            strokeWidth="14"
            pathLength="100"
            strokeDasharray={`${(clamped / safeMax) * 100} 100`}
            transform="rotate(-90 60 60)"
            className={cn("chart-pop", strokeClass(tone))}
          />
        )}
        <text
          x="60"
          y="68"
          textAnchor="middle"
          fontSize="22"
          fontWeight="800"
          className="fill-fg font-mono"
        >
          {centerText ?? `${percent} %`}
        </text>
      </svg>
      <figcaption className="grid min-w-0 gap-0.5">
        <span className="wrap-anywhere text-sm font-bold">{label}</span>
        <span className="font-mono text-xs tabular-nums text-fg-dim">
          {text}
        </span>
      </figcaption>
    </figure>
  );
}
