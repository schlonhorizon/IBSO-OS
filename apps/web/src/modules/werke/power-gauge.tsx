import type { CapacityResult } from "@ibso/shared";
import { useEffect, useRef, useState } from "react";
import { cn, StatGrid, StatItem } from "../../ui";
import "./power-gauge.css";

type Power = CapacityResult["power"];

/** Anzahl der Segmente der Leiste (feste Zahl, damit nichts springt). */
export const POWER_SEGMENTS = 20;

export type PowerState =
  | "ohne-erzeugung"
  | "unterdeckung"
  | "ausgeglichen"
  | "reserve";

export interface PowerGaugeModel {
  state: PowerState;
  /** Skalenende: Erzeugung, bei Unterdeckung der Verbrauch. */
  totalMw: number;
  /** Verbrauch (Orange), Reserve (dunkel/blau) und Fehlmenge (Rot) in Segmenten. */
  consumedCells: number;
  reserveCells: number;
  deficitCells: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Rein: teilt die Strombilanz auf die Segmente auf (Berechnung der Bilanz bleibt beim Server). */
export function describePower(power: Power): PowerGaugeModel {
  const generated = Math.max(0, power.generatedMw);
  const consumed = Math.max(0, power.consumedMw);
  const cells = POWER_SEGMENTS;

  if (generated <= 0) {
    return {
      state: "ohne-erzeugung",
      totalMw: consumed,
      consumedCells: 0,
      reserveCells: 0,
      deficitCells: consumed > 0 ? cells : 0,
    };
  }
  if (power.freeMw < 0) {
    const filled = clamp(
      Math.round((generated / Math.max(consumed, generated)) * cells),
      1,
      cells - 1,
    );
    return {
      state: "unterdeckung",
      totalMw: Math.max(consumed, generated),
      consumedCells: filled,
      reserveCells: 0,
      deficitCells: cells - filled,
    };
  }
  if (power.freeMw === 0) {
    return {
      state: "ausgeglichen",
      totalMw: generated,
      consumedCells: cells,
      reserveCells: 0,
      deficitCells: 0,
    };
  }
  const filled = clamp(
    Math.round((consumed / generated) * cells),
    consumed > 0 ? 1 : 0,
    cells - 1,
  );
  return {
    state: "reserve",
    totalMw: generated,
    consumedCells: filled,
    reserveCells: cells - filled,
    deficitCells: 0,
  };
}

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });
const mw = (value: number) => `${number.format(value)} MW`;

/** Text für Screenreader: dasselbe wie die Leiste zeigt, in Worten. */
export function powerValueText(power: Power, model: PowerGaugeModel): string {
  switch (model.state) {
    case "ohne-erzeugung":
      return power.consumedMw > 0
        ? `Keine Erzeugung, ${mw(power.consumedMw)} Verbrauch ungedeckt`
        : "Keine Erzeugung, kein Verbrauch";
    case "unterdeckung":
      return `${mw(power.consumedMw)} Verbrauch bei ${mw(power.generatedMw)} Erzeugung, Unterdeckung ${mw(-power.freeMw)}`;
    case "ausgeglichen":
      return `Erzeugung und Verbrauch ausgeglichen bei ${mw(power.generatedMw)}`;
    default:
      return `${mw(power.consumedMw)} von ${mw(power.generatedMw)} verbraucht, ${mw(power.freeMw)} frei`;
  }
}

const STATE_NOTES: Record<PowerState, string> = {
  "ohne-erzeugung": "Keine Erzeugung gemeldet.",
  unterdeckung: "Der Verbrauch übersteigt die Erzeugung.",
  ausgeglichen: "Erzeugung und Verbrauch halten sich die Waage.",
  reserve: "Der Verbrauch liegt unter der Erzeugung.",
};

const COUNT_UP_MS = 700;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function canAnimate() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    !window.matchMedia(REDUCED_MOTION).matches
  );
}

function decimalsOf(value: number) {
  const [, fraction = ""] = String(Math.abs(value)).split(".");
  return Math.min(4, fraction.length);
}

/**
 * Zählt eine Zahl kurz hoch (beim Einblenden und bei neuen Werten).
 * Liefert `null`, solange nichts zu animieren ist: Dann gilt der Endwert.
 * Bei reduzierter Bewegung und im Server-Rendering bleibt es immer `null`.
 */
function useCountUp(target: number): number | null {
  const shown = useRef(0);
  const [live, setLive] = useState<number | null>(() =>
    canAnimate() && target !== 0 ? 0 : null,
  );

  useEffect(() => {
    if (!canAnimate() || shown.current === target) {
      shown.current = target;
      setLive(null);
      return;
    }
    const from = shown.current;
    const places = 10 ** Math.max(decimalsOf(from), decimalsOf(target));
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / COUNT_UP_MS);
      if (progress >= 1) {
        shown.current = target;
        setLive(null);
        return;
      }
      const eased = 1 - (1 - progress) ** 3;
      shown.current =
        Math.round((from + (target - from) * eased) * places) / places;
      setLive(shown.current);
      frame = requestAnimationFrame(step);
    };
    setLive(from);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return live;
}

/**
 * Zahl mit Einheit. Der Endwert steht immer als Text im Dokument und gibt die
 * Breite vor; das Hochzählen liegt als stummer Aufsatz darüber, so springt nichts.
 */
function CountedMw({ value }: { value: number }) {
  const live = useCountUp(value);
  return (
    <span className="werke-power-count" data-counting={live !== null}>
      <span className="werke-power-count-final">{mw(value)}</span>
      {live !== null && (
        <span className="werke-power-count-live" aria-hidden="true">
          {mw(live)}
        </span>
      )}
    </span>
  );
}

const SEGMENT_IDS = Array.from(
  { length: POWER_SEGMENTS },
  (_, position) => `segment-${position + 1}`,
);

/** Segmentierte Leiste wie auf einer Kraftwerkstafel: Verbrauch, Reserve, Fehlmenge. */
export function PowerGauge({ power }: { power: Power }) {
  const model = describePower(power);
  const { consumedCells, reserveCells, deficitCells } = model;
  const legend = [
    consumedCells > 0 && { kind: "consumed", label: "Verbrauch" },
    reserveCells > 0 && { kind: "reserve", label: "Reserve" },
    deficitCells > 0 && { kind: "deficit", label: "Fehlmenge" },
  ].filter((entry) => entry !== false);

  return (
    <div
      className="werke-power-gauge-panel"
      data-power-state={model.state}
      data-deficit={deficitCells > 0}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: <meter> kann die Segmente nicht als Kinder tragen */}
      <div
        role="meter"
        aria-label="Auslastung der Stromerzeugung"
        aria-valuemin={0}
        aria-valuemax={Math.max(model.totalMw, 1)}
        aria-valuenow={Math.max(0, power.consumedMw)}
        aria-valuetext={powerValueText(power, model)}
        className="werke-power-gauge"
        data-werke-power-gauge={model.state}
      >
        {SEGMENT_IDS.map((id, position) => {
          const kind =
            position < consumedCells
              ? "consumed"
              : position < consumedCells + reserveCells
                ? "reserve"
                : position < consumedCells + reserveCells + deficitCells
                  ? "deficit"
                  : "empty";
          return (
            <span
              key={id}
              className="werke-power-cell"
              data-kind={kind}
              data-edge={
                kind === "consumed" && position === consumedCells - 1
                  ? "true"
                  : undefined
              }
            />
          );
        })}
      </div>
      <div className="werke-power-foot">
        <ul className="werke-power-legend">
          {legend.map((entry) => (
            <li key={entry.kind}>
              <span
                className="werke-power-swatch"
                data-kind={entry.kind}
                aria-hidden="true"
              />
              {entry.label}
            </li>
          ))}
        </ul>
        {model.totalMw > 0 && (
          <span className="werke-power-scale">{`Skala 0 bis ${mw(model.totalMw)}`}</span>
        )}
      </div>
      <p
        className={cn(
          "werke-power-note",
          model.state === "unterdeckung" && "text-danger",
        )}
      >
        {STATE_NOTES[model.state]}
      </p>
    </div>
  );
}

/** Strombilanz im Werksregister: drei Kennzahlen und die Leiste darunter. */
export function PowerBalance({ power }: { power: Power }) {
  const deficit = power.freeMw < 0;
  return (
    <fieldset
      aria-label="Strombilanz"
      className="werke-power"
      data-power-state={describePower(power).state}
    >
      <StatGrid columns={3}>
        <StatItem
          variant="mono"
          label="Erzeugt"
          value={<CountedMw value={power.generatedMw} />}
        />
        <StatItem
          variant="mono"
          label="Verbraucht"
          value={<CountedMw value={power.consumedMw} />}
        />
        <StatItem
          variant="mono"
          label={deficit ? "Frei (Unterdeckung)" : "Frei"}
          value={
            <span className={cn(deficit && "text-danger")}>
              <CountedMw value={power.freeMw} />
            </span>
          }
        />
      </StatGrid>
      <PowerGauge power={power} />
    </fieldset>
  );
}
