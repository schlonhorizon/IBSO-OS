import { Check, Delete, Lock, RotateCcw } from "lucide-react";
import { type KeyboardEvent, useMemo, useState } from "react";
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
  label?: string;
  className?: string;
}

const DIGITS_TOP = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function PinPad({
  length = 4,
  value,
  defaultValue = "",
  onChange,
  onComplete,
  status = "idle",
  statusMessage,
  disabled = false,
  label = "PIN-Eingabe",
  className,
}: PinPadProps) {
  const [internalPin, setInternalPin] = useState(
    defaultValue.replace(/\D/g, "").slice(0, length),
  );
  const isControlled = value !== undefined;
  const pin = isControlled
    ? value.replace(/\D/g, "").slice(0, length)
    : internalPin;
  const isDisabled = disabled || status === "locked";

  const slotIds = useMemo(
    () => Array.from({ length }, (_, index) => `pin-slot-${index + 1}`),
    [length],
  );

  function updatePin(next: string) {
    if (!isControlled) {
      setInternalPin(next);
    }
    onChange?.(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  }

  function appendDigit(digit: string) {
    if (isDisabled || pin.length >= length) {
      return;
    }
    updatePin(pin + digit);
  }

  function removeLast() {
    if (isDisabled || pin.length === 0) {
      return;
    }
    updatePin(pin.slice(0, -1));
  }

  function clearAll() {
    if (isDisabled || pin.length === 0) {
      return;
    }
    updatePin("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (isDisabled) {
      return;
    }
    if (event.key >= "0" && event.key <= "9") {
      event.preventDefault();
      appendDigit(event.key);
    } else if (event.key === "Backspace") {
      event.preventDefault();
      removeLast();
    } else if (event.key === "Escape" || event.key === "Delete") {
      event.preventDefault();
      clearAll();
    }
  }

  const slotBorderClass =
    status === "error" || status === "locked"
      ? "border-danger fx-glow-danger"
      : status === "success"
        ? "border-success fx-glow-success"
        : "border-line";

  return (
    <section
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={cn(
        "w-full min-w-0 max-w-[var(--pinpad-width)] border-[length:var(--border)] border-line bg-surface p-5",
        status === "error" && "border-danger",
        status === "success" && "border-success",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
          {label}
        </span>
        <span className="font-mono text-[11px] font-bold tabular-nums text-fg-faint">
          {pin.length}/{length}
        </span>
      </div>

      <fieldset
        aria-label={`${pin.length} von ${length} Stellen eingegeben`}
        className={cn(
          "m-0 mb-4 grid grid-cols-4 gap-2.5 border-0 p-0",
          status === "error" && "fx-shake",
        )}
      >
        {slotIds.map((slotId, index) => {
          const filled = index < pin.length;
          const isActive = !isDisabled && index === pin.length;
          return (
            <div
              key={slotId}
              className={cn(
                "flex h-14 items-center justify-center border-[length:var(--border)] bg-input fx-transition-fast",
                slotBorderClass,
                isActive && status === "idle" && "border-blue fx-glow-focus",
                filled && status === "idle" && "border-neon fx-glow-soft",
              )}
            >
              {status === "locked" ? (
                <Lock
                  className="h-4 w-4 text-danger"
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              ) : status === "success" && filled ? (
                <Check
                  className="h-5 w-5 text-success"
                  strokeWidth={3}
                  aria-hidden="true"
                />
              ) : filled ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-3.5 w-3.5",
                    status === "error" ? "bg-danger" : "bg-orange",
                  )}
                />
              ) : (
                <span aria-hidden="true" className="h-1 w-3 bg-line-soft" />
              )}
            </div>
          );
        })}
      </fieldset>

      <div
        role="status"
        aria-live="polite"
        className={cn(
          "mb-4 flex min-h-5 items-center wrap-anywhere font-mono text-xs font-bold uppercase tracking-[0.06em]",
          status === "error" || status === "locked"
            ? "text-danger"
            : status === "success"
              ? "text-success"
              : "text-fg-faint",
        )}
      >
        {statusMessage ??
          (status === "locked"
            ? "Zugang vorübergehend gesperrt"
            : status === "success"
              ? "PIN bestätigt"
              : status === "error"
                ? "PIN ungültig"
                : "4-stellige PIN eingeben")}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {DIGITS_TOP.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={isDisabled}
            aria-label={`Ziffer ${digit}`}
            onClick={() => appendDigit(digit)}
            className="flex h-14 items-center justify-center border-[length:var(--border)] border-line bg-bg font-mono text-2xl font-bold text-fg fx-transition-fast hover:border-neon hover:text-accent hover:fx-glow-soft active:bg-orange active:text-on-orange active:border-orange active:fx-press disabled:opacity-40 disabled:pointer-events-none"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={isDisabled || pin.length === 0}
          aria-label="Eingabe leeren"
          title="Eingabe leeren"
          onClick={clearAll}
          className="flex h-14 items-center justify-center border-[length:var(--border)] border-line bg-surface-2 text-fg-dim fx-transition-fast hover:border-strong hover:text-fg active:fx-press disabled:opacity-40 disabled:pointer-events-none"
        >
          <RotateCcw className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={isDisabled}
          aria-label="Ziffer 0"
          onClick={() => appendDigit("0")}
          className="flex h-14 items-center justify-center border-[length:var(--border)] border-line bg-bg font-mono text-2xl font-bold text-fg fx-transition-fast hover:border-neon hover:text-accent hover:fx-glow-soft active:bg-orange active:text-on-orange active:border-orange active:fx-press disabled:opacity-40 disabled:pointer-events-none"
        >
          0
        </button>

        <button
          type="button"
          disabled={isDisabled || pin.length === 0}
          aria-label="Letzte Ziffer löschen"
          title="Letzte Ziffer löschen"
          onClick={removeLast}
          className="flex h-14 items-center justify-center border-[length:var(--border)] border-line bg-surface-2 text-fg-dim fx-transition-fast hover:border-strong hover:text-fg active:fx-press disabled:opacity-40 disabled:pointer-events-none"
        >
          <Delete className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
