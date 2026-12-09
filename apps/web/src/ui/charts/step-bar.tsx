import { cn } from "../cn";

export interface StepBarProps {
  label: string;
  steps: ReadonlyArray<{ id: string; label: string }>;
  /** Anzahl erreichter Schritte von vorn. */
  reached: number;
  className?: string;
}

/** Stufenleiste: erreichte Stufen sind gefüllt und fett, offene gestrichelt. Zahl und Text, nicht nur Farbe. */
export function StepBar({ label, steps, reached, className }: StepBarProps) {
  return (
    <div className={cn("grid min-w-0 gap-1", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-[var(--space-1)] text-sm">
        <span className="font-bold">{label}</span>
        <span className="font-mono text-xs tabular-nums text-fg-dim">
          {reached} von {steps.length} erreicht
        </span>
      </div>
      <ol className="chart-stagger grid min-w-0 auto-cols-fr grid-flow-col gap-1">
        {steps.map((step, index) => {
          const done = index < reached;
          return (
            <li
              key={step.id}
              className={cn(
                "chart-pop min-w-0 border-[length:var(--border-mid)] px-1 py-1.5 text-center font-mono text-xs tabular-nums",
                done
                  ? "border-line bg-orange font-bold text-on-orange"
                  : "border-dashed border-line-soft text-fg-dim",
              )}
            >
              <span aria-hidden="true">{step.label}</span>
              <span className="sr-only">
                {step.label}: {done ? "erreicht" : "offen"}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
