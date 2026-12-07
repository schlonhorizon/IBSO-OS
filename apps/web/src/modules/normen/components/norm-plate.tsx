import { Badge, cn } from "../../../ui";

export interface NormPlateProps {
  label: string;
  ibsoId: string;
  title: string;
  seriesLine: string;
  loading?: boolean;
  className?: string;
}

export function NormPlate({
  label,
  ibsoId,
  title,
  seriesLine,
  loading = false,
  className,
}: NormPlateProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden border-[length:var(--border)] border-black bg-orange p-5 pr-16 text-on-orange outline-[length:var(--border-mid)] outline-solid outline-neon fx-glow",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-10 border-l-[length:var(--border-mid)] border-black fx-hazard"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
          {label}
        </span>
        <Badge variant="valid" className="border-black">
          Gültig
        </Badge>
      </div>

      <div
        className={cn(
          "mt-3 mb-3 font-wider text-4xl font-black leading-none tracking-[-0.03em] whitespace-nowrap fx-transition sm:text-5xl",
          loading && "opacity-40",
        )}
      >
        {ibsoId}
      </div>

      <div className="min-h-6 wrap-anywhere text-lg font-extrabold leading-snug">
        {title}
      </div>

      <div className="mt-3 min-h-6 wrap-anywhere border-t-[length:var(--border-mid)] border-black pt-2.5 font-mono text-xs font-bold">
        {seriesLine || "\u00A0"}
      </div>
    </div>
  );
}
