import { Delete, Lock, RotateCcw } from "lucide-react";
import {
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";

export type PinPadStatus = "idle" | "error" | "success" | "locked";

export interface PinPadProps {
  length?: number;
  value?: string;
  defaultValue?: string;
  onChange?: (pin: string) => void;
  onComplete?: (pin: string) => void;
  status?: PinPadStatus;
  statusMessage?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  inheritTheme?: boolean;
  ref?: RefObject<HTMLElement | null>;
  label?: string;
  className?: string;
}

const keys = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "clear",
  "0",
  "delete",
];
/* Siebensegment-Geometrie: Mittellinien auf einem Rechteck von 5/5 bis 55/95,
   Segmentstärke 10, sechseckige Segmente mit 45°-Spitzen. Dadurch sind alle
   Fugen gleich breit (2 × 1,6 / √2). Die Gruppe wird leicht kursiv gestellt. */
const segmentGap = 1.6;
const half = 5;
function horizontal(y: number) {
  const [start, end] = [5 + segmentGap, 55 - segmentGap];
  return `M${start} ${y}L${start + half} ${y - half}H${end - half}L${end} ${y}L${end - half} ${y + half}H${start + half}Z`;
}
function vertical(x: number, top: number, bottom: number) {
  const [start, end] = [top + segmentGap, bottom - segmentGap];
  return `M${x} ${start}L${x + half} ${start + half}V${end - half}L${x} ${end}L${x - half} ${end - half}V${start + half}Z`;
}
const segments = [
  { id: "a", path: horizontal(5) },
  { id: "b", path: vertical(55, 5, 50) },
  { id: "c", path: vertical(55, 50, 95) },
  { id: "d", path: horizontal(95) },
  { id: "e", path: vertical(5, 50, 95) },
  { id: "f", path: vertical(5, 5, 50) },
  { id: "g", path: horizontal(50) },
] as const;
const glyphs: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abdeg",
  "3": "abcdg",
  "4": "bcfg",
  "5": "acdfg",
  "6": "acdefg",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  masked: "g",
};
const slant = "translate(10.5 0) skewX(-6)";

type SegmentDigitState = "empty" | "digit" | "masked";

function SegmentDigit({
  digit,
  state,
  next,
}: {
  digit?: string;
  state: SegmentDigitState;
  next: boolean;
}) {
  const lit =
    state === "digit" && digit
      ? (glyphs[digit] ?? "")
      : state === "masked"
        ? glyphs.masked
        : "";
  return (
    <span
      aria-hidden="true"
      className="pinpad-digit"
      data-state={state}
      data-next={next}
    >
      <svg
        className="pinpad-ghost"
        viewBox="0 0 71 100"
        aria-hidden="true"
        focusable="false"
      >
        <g transform={slant}>
          {segments.map((segment) => (
            <path key={segment.id} d={segment.path} />
          ))}
        </g>
      </svg>
      <svg
        className="pinpad-lit"
        viewBox="0 0 71 100"
        aria-hidden="true"
        focusable="false"
      >
        <g transform={slant}>
          {segments.map((segment) => (
            <path
              key={segment.id}
              d={segment.path}
              data-segment={segment.id}
              data-on={lit.includes(segment.id)}
            />
          ))}
        </g>
      </svg>
      <span className="pinpad-caret" />
    </span>
  );
}

function readRevealDuration() {
  const value = getComputedStyle(document.documentElement).getPropertyValue(
    "--pinpad-reveal-duration-ms",
  );
  return Number.parseFloat(value) || 600;
}
const statusText = {
  idle: "PIN eingeben",
  error: "PIN ungültig",
  success: "Zugang freigegeben",
  locked: "Zugang vorübergehend gesperrt",
};

export function PinPad({
  length = 4,
  value,
  defaultValue = "",
  onChange,
  onComplete,
  status = "idle",
  statusMessage,
  disabled = false,
  autoFocus = false,
  inheritTheme = false,
  ref,
  label = "PIN-Eingabe",
  className,
}: PinPadProps) {
  const [internalPin, setInternalPin] = useState(defaultValue);
  const [pressed, setPressed] = useState<string>();
  const internalPanel = useRef<HTMLElement>(null);
  const panel = ref ?? internalPanel;
  const pin = (value ?? internalPin).replace(/\D/g, "").slice(0, length);
  const [reveal, setReveal] = useState<{ pin: string; index?: number }>({
    pin,
  });
  if (reveal.pin !== pin) {
    const added =
      pin.length === reveal.pin.length + 1 && pin.startsWith(reveal.pin);
    setReveal({ pin, index: added ? pin.length - 1 : undefined });
  }
  const revealed = reveal.pin === pin ? reveal.index : undefined;
  const isDisabled = disabled || status === "locked";
  const slots = Array.from({ length }, (_, index) => `digit-${index + 1}`);

  /* Eine frisch getippte Ziffer leuchtet kurz als echte Ziffer auf und wird
     danach zum Mittelstrich. Löschen oder eine neue Ziffer beenden das sofort. */
  useEffect(() => {
    if (revealed === undefined) return;
    const timer = setTimeout(
      () =>
        setReveal((current) =>
          current.pin === pin ? { ...current, index: undefined } : current,
        ),
      readRevealDuration(),
    );
    return () => clearTimeout(timer);
  }, [pin, revealed]);

  useEffect(() => {
    if (autoFocus) {
      panel.current?.focus({ preventScroll: true });
    }
  }, [autoFocus, panel]);

  function activate(key: string) {
    if (isDisabled) return;
    const next =
      key === "clear"
        ? ""
        : key === "delete"
          ? pin.slice(0, -1)
          : `${pin}${key}`;
    if (next === pin || next.length > length) return;
    if (value === undefined) setInternalPin(next);
    onChange?.(next);
    if (next.length === length) onComplete?.(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (
      isDisabled ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.nativeEvent.isComposing
    )
      return;
    let key = event.key;
    if (key === "Backspace") key = "delete";
    if (key === "Escape" || key === "Delete") key = "clear";
    if (!keys.includes(key)) return;
    event.preventDefault();
    if (!event.repeat) {
      setPressed(key);
      activate(key);
    }
  }

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={label}
      data-theme={inheritTheme ? undefined : "dark"}
      data-pin-status={status}
      onKeyDown={handleKeyDown}
      onKeyUp={() => setPressed(undefined)}
      onBlur={() => setPressed(undefined)}
      className={cn(
        "pinpad w-full min-w-0 max-w-[var(--pinpad-width)]",
        className,
      )}
    >
      <div className="pinpad-heading">
        <Lock className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div className="pinpad-display">
        <fieldset
          className="pinpad-readout"
          aria-label={`${pin.length} von ${length} Stellen eingegeben`}
        >
          {slots.map((slot, index) => (
            <SegmentDigit
              key={slot}
              digit={pin[index]}
              state={
                index >= pin.length
                  ? "empty"
                  : index === revealed && status !== "success"
                    ? "digit"
                    : "masked"
              }
              next={!isDisabled && index === pin.length}
            />
          ))}
        </fieldset>
        <div className="pinpad-signal" role="status">
          {statusMessage ?? statusText[status]}
        </div>
      </div>
      <div className="pinpad-keys">
        {keys.map((key) => {
          const isAction = key === "clear" || key === "delete";
          const name =
            key === "clear"
              ? "Eingabe leeren"
              : key === "delete"
                ? "Letzte Ziffer löschen"
                : `Ziffer ${key}`;
          return (
            <button
              key={key}
              type="button"
              aria-label={name}
              title={isAction ? name : undefined}
              data-action={isAction}
              data-pressed={pressed === key}
              disabled={isDisabled || (isAction && !pin)}
              className="pinpad-key"
              onClick={() => activate(key)}
            >
              <span className="pinpad-keycap">
                {key === "clear" ? (
                  <RotateCcw className="size-6" aria-hidden="true" />
                ) : key === "delete" ? (
                  <Delete className="size-6" aria-hidden="true" />
                ) : (
                  key
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="pinpad-truss" aria-hidden="true" />
    </section>
  );
}
