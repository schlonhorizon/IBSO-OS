import { cn } from "../cn";

/** Ton einer Serie: Index in der Palette (0–7, wird umlaufend benutzt) oder „neutral“. */
export type ChartTone = number | "neutral";

export const SERIES_COUNT = 8;
export const NEUTRAL_INDEX = SERIES_COUNT;

// Vollständige Klassennamen, damit Tailwind sie findet.
const fillClasses = [
  "fill-[var(--chart-series-1)]",
  "fill-[var(--chart-series-2)]",
  "fill-[var(--chart-series-3)]",
  "fill-[var(--chart-series-4)]",
  "fill-[var(--chart-series-5)]",
  "fill-[var(--chart-series-6)]",
  "fill-[var(--chart-series-7)]",
  "fill-[var(--chart-series-8)]",
  "fill-[var(--chart-neutral)]",
] as const;

const strokeClasses = [
  "stroke-[var(--chart-series-1)]",
  "stroke-[var(--chart-series-2)]",
  "stroke-[var(--chart-series-3)]",
  "stroke-[var(--chart-series-4)]",
  "stroke-[var(--chart-series-5)]",
  "stroke-[var(--chart-series-6)]",
  "stroke-[var(--chart-series-7)]",
  "stroke-[var(--chart-series-8)]",
  "stroke-[var(--chart-neutral)]",
] as const;

/** Linienmuster je Ton (Strichlänge, Lücke); Vollinie für den ersten Ton. */
const dashes = [
  undefined,
  "6 2",
  "1 2.5",
  "8 2 1 2",
  "3 2",
  "10 3",
  "2 2",
  "5 2 1 2 1 2",
  "4 4",
] as const;

export function toneIndex(tone: ChartTone): number {
  if (tone === "neutral") return NEUTRAL_INDEX;
  return ((Math.trunc(tone) % SERIES_COUNT) + SERIES_COUNT) % SERIES_COUNT;
}

export function toneFillClass(tone: ChartTone): string {
  return fillClasses[toneIndex(tone)] ?? fillClasses[0];
}

/** Musternamen je Ton (für Beschreibungen und Tests). */
export const PATTERN_NAMES = [
  "Vollfläche",
  "Diagonale",
  "Punkte",
  "Waagerecht",
  "Kreuzraster",
  "Senkrecht",
  "Gegendiagonale",
  "Große Punkte",
  "Kreuze",
] as const;

const overlays: Record<number, "lines" | "dots" | "none"> = {
  0: "none",
  1: "lines",
  2: "dots",
  3: "lines",
  4: "lines",
  5: "lines",
  6: "lines",
  7: "dots",
  8: "lines",
};
const linePaths: Record<number, string> = {
  1: "M-2 2L2 -2M0 8L8 0M6 10L10 6",
  3: "M0 4H8",
  4: "M0 4H8M4 0V8",
  5: "M4 0V8",
  6: "M-2 6L2 10M0 0L8 8M6 -2L10 2",
  8: "M1 1L7 7M7 1L1 7",
};
const dotPoints: Record<number, ReadonlyArray<[number, number, number]>> = {
  2: [
    [2, 2, 1],
    [6, 6, 1],
  ],
  7: [[4, 4, 2.2]],
};

export function patternId(uid: string, tone: ChartTone) {
  return `${uid}-t${toneIndex(tone)}`;
}

/** Füllung als `url(#…)`; das Muster muss per `PatternDef` im selben SVG stehen. */
export function patternFill(uid: string, tone: ChartTone) {
  return `url(#${patternId(uid, tone)})`;
}

/** Eine SVG-Musterkachel: Serienfarbe plus Muster als zweite Unterscheidung neben der Farbe. */
export function PatternDef({ uid, tone }: { uid: string; tone: ChartTone }) {
  const index = toneIndex(tone);
  const kind = overlays[index] ?? "none";
  return (
    <pattern
      id={patternId(uid, tone)}
      width="8"
      height="8"
      patternUnits="userSpaceOnUse"
    >
      <rect width="8" height="8" className={toneFillClass(tone)} />
      {kind === "lines" && (
        <path
          d={linePaths[index]}
          fill="none"
          strokeWidth="1.2"
          className="stroke-[var(--chart-pattern-ink)]"
        />
      )}
      {kind === "dots" &&
        dotPoints[index]?.map(([cx, cy, r]) => (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={r}
            className="fill-[var(--chart-pattern-ink)]"
          />
        ))}
    </pattern>
  );
}

/** Kleines Farb-und-Muster-Feld für Legenden und Tooltips. */
export function SeriesSwatch({
  uid,
  tone,
  className,
}: {
  uid: string;
  tone: ChartTone;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0 border-[length:var(--border-thin)] border-line",
        className,
      )}
    >
      <defs>
        <PatternDef uid={uid} tone={tone} />
      </defs>
      <rect width="16" height="16" fill={patternFill(uid, tone)} />
    </svg>
  );
}

export function toneStrokeClass(tone: ChartTone): string {
  return strokeClasses[toneIndex(tone)] ?? strokeClasses[0];
}

/** Strichmuster einer Linie: zweite Unterscheidung neben der Farbe. */
export function toneDash(tone: ChartTone): string | undefined {
  return dashes[toneIndex(tone)];
}
