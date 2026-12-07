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
const segments = [
  "top",
  "upper-right",
  "lower-right",
  "bottom",
  "lower-left",
  "upper-left",
  "middle",
];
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
  ref,
  label = "PIN-Eingabe",
  className,
}: PinPadProps) {
  const [internalPin, setInternalPin] = useState(defaultValue);
  const [pressed, setPressed] = useState<string>();
  const internalPanel = useRef<HTMLElement>(null);
  const panel = ref ?? internalPanel;
  const pin = (value ?? internalPin).replace(/\D/g, "").slice(0, length);
  const isDisabled = disabled || status === "locked";
  const slots = Array.from({ length }, (_, index) => `digit-${index + 1}`);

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
      data-theme="dark"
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
          {slots.map((slot, index) => {
            const filled = index < pin.length;
            return (
              <span
                key={slot}
                aria-hidden="true"
                className="pinpad-digit"
                data-filled={filled}
                data-next={!isDisabled && index === pin.length}
              >
                {segments.map((segment) => (
                  <i key={segment} data-segment={segment} />
                ))}
              </span>
            );
          })}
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
                  <RotateCcw className="size-5" aria-hidden="true" />
                ) : key === "delete" ? (
                  <Delete className="size-5" aria-hidden="true" />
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
