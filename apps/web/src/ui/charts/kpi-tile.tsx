import type { ReactNode } from "react";
import { cn } from "../cn";
import { MeterBar, type MeterBarAccent } from "../meter-bar";
import { Tile, type TileAccent } from "../tile";
import { formatNumber } from "./format";

export interface KpiTileProps {
  label: string;
  value: ReactNode;
  /** Zusatzzeile, z. B. „von 42“. */
  hint?: string;
  /** Mit Fortschritt: Balken unter dem Wert, Text „value von max“. */
  progress?: { value: number; max: number };
  accent?: TileAccent;
  className?: string;
}

const meterAccent: Record<TileAccent, MeterBarAccent> = {
  orange: "orange",
  blue: "blue",
  neutral: "neutral",
};

/** Kennzahl-Kachel aus dem Tile-Baustein: Wert groß, Beschriftung klein, optional Fortschritt. */
export function KpiTile({
  label,
  value,
  hint,
  progress,
  accent = "orange",
  className,
}: KpiTileProps) {
  return (
    <Tile
      accent={accent}
      className={cn("grid content-between gap-[var(--space-1)]", className)}
      title={
        progress
          ? `${label}: ${formatNumber(progress.value)} von ${formatNumber(progress.max)}`
          : undefined
      }
    >
      <div className="wrap-anywhere text-[11px] font-bold uppercase tracking-[0.1em] text-tile-dim">
        {label}
      </div>
      <div className="wrap-anywhere font-mono text-3xl font-bold leading-none tabular-nums text-tile-ink">
        {value}
      </div>
      {progress && (
        <>
          <MeterBar
            value={progress.value}
            max={progress.max}
            accent={meterAccent[accent]}
            ariaLabel={`${label}: ${formatNumber(progress.value)} von ${formatNumber(progress.max)}`}
          />
          <div className="font-mono text-xs tabular-nums text-tile-dim">
            {formatNumber(progress.value)} von {formatNumber(progress.max)}
          </div>
        </>
      )}
      {hint && <div className="text-xs text-tile-dim">{hint}</div>}
    </Tile>
  );
}
