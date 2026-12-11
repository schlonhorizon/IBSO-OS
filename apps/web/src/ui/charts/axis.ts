/** Reine Hilfen für Achsen: runde Skala für Y, runde Zeitmarken für X. */

export interface NiceScale {
  /** Obere Grenze der Achse (immer ein Teilstrich). */
  max: number;
  step: number;
  /** Teilstriche von 0 bis `max`, aufsteigend. */
  ticks: number[];
}

/** Kleinste Achse: Werte bis 3 ergeben 0, 1, 2, 3. */
const MIN_SCALE = 3;
const TARGET_TICKS = 4.5;

/** Runde Schritte 1, 2, 5 je Zehnerpotenz; 2,5 nur bei ganzen Zahlen (ab Schritt 25). */
function stepCandidates(max: number) {
  const steps: number[] = [];
  for (let power = 1; power <= max * 10; power *= 10) {
    steps.push(power, power * 2);
    if (power >= 10) steps.push(power * 2.5);
    steps.push(power * 5);
  }
  return steps;
}

/**
 * Runde Y-Skala von 0 bis über den größten Wert. Bevorzugt 4 bis 5 Teilstriche
 * (inklusive 0) mit Schritten 1, 2, 5 (bzw. 2,5) je Zehnerpotenz; nur bei sehr
 * kleinen oder ungünstigen Wertebereichen sind es 3 oder 6.
 */
export function niceScale(value: number): NiceScale {
  const top = Math.max(MIN_SCALE, Number.isFinite(value) ? value : 0);
  let best: { step: number; count: number } | undefined;
  for (const step of stepCandidates(top)) {
    const count = Math.ceil(top / step - 1e-9) + 1;
    const distance = Math.abs(count - TARGET_TICKS);
    const bestDistance = best
      ? Math.abs(best.count - TARGET_TICKS)
      : Number.POSITIVE_INFINITY;
    if (count >= 3 && distance < bestDistance) best = { step, count };
  }
  const { step, count } = best ?? { step: top, count: 2 };
  return {
    step,
    max: step * (count - 1),
    ticks: Array.from({ length: count }, (_, index) => index * step),
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Runde Zeitschritte in Millisekunden, aufsteigend. */
const TIME_STEPS = [
  5 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
  14 * DAY,
  28 * DAY,
  91 * DAY,
];

export interface TimeTicks {
  /** Zeitstempel (ms), aufsteigend, innerhalb von `first` bis `last`. */
  ticks: number[];
  /** Abstand der Marken unter einem Tag: dann gehört die Uhrzeit ins Label. */
  withTime: boolean;
}

/** Lokale Mitternacht am oder nach `time`. */
function ceilToDay(time: number) {
  const day = new Date(time);
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  return midnight.getTime() >= time
    ? midnight
    : new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
}

/** Runde Marken (volle Stunden bzw. lokale Tage) in einem Schritt, der in `first` bis `last` passt. */
function alignedTicks(first: number, last: number, step: number) {
  const ticks: number[] = [];
  const start = ceilToDay(first);
  if (step >= DAY) {
    const days = Math.round(step / DAY);
    for (let k = 0; ; k += 1) {
      const tick = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + k * days,
      ).getTime();
      if (tick > last) break;
      if (tick >= first) ticks.push(tick);
    }
    return ticks;
  }
  // Unter einem Tag: Vielfache des Schritts ab lokaler Mitternacht vor `first`.
  const base = new Date(first);
  const origin = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
  ).getTime();
  const from = origin + Math.ceil((first - origin) / step) * step;
  for (let tick = from; tick <= last; tick += step) ticks.push(tick);
  return ticks;
}

/**
 * Runde Zeitmarken: wählt den kleinsten runden Schritt, der höchstens `maxCount`
 * Marken ergibt; sind es dann weniger als `minCount`, werden `minCount`
 * gleichmäßig verteilte Marken (Anfang und Ende inklusive) genommen.
 */
export function timeTicks(
  first: number,
  last: number,
  { minCount = 4, maxCount = 6 }: { minCount?: number; maxCount?: number } = {},
): TimeTicks {
  const span = last - first;
  if (!(span > 0)) return { ticks: [first], withTime: false };
  for (const step of TIME_STEPS) {
    if (span / step > maxCount + 1) continue;
    const ticks = alignedTicks(first, last, step);
    if (ticks.length >= minCount && ticks.length <= maxCount)
      return { ticks, withTime: step < DAY };
  }
  const count = Math.min(maxCount, Math.max(minCount, 5));
  const ticks = Array.from(
    { length: count },
    (_, index) => first + (span * index) / (count - 1),
  );
  return { ticks, withTime: span / (count - 1) < DAY };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** „05.12.“, mit Uhrzeit „05.12. 18:30“, bei langen Zeiträumen mit Jahr „05.12.26“. */
export function formatTick(
  time: number,
  { withTime, withYear }: { withTime: boolean; withYear?: boolean },
) {
  const date = new Date(time);
  const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`;
  const year = withYear ? String(date.getFullYear()).slice(-2) : "";
  return withTime
    ? `${day}${year} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${day}${year}`;
}
