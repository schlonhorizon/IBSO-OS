import { Toggle as RadixToggle } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface ToggleProps {
  label: string;
  icon?: ReactNode;
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: (pressed: boolean) => void;
  onLabel?: string;
  offLabel?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
}

export function Toggle({
  label,
  icon,
  pressed,
  defaultPressed,
  onPressedChange,
  onLabel = "An",
  offLabel = "Aus",
  disabled = false,
  className,
  title,
}: ToggleProps) {
  return (
    <RadixToggle.Root
      pressed={pressed}
      defaultPressed={defaultPressed}
      onPressedChange={onPressedChange}
      disabled={disabled}
      title={title ?? label}
      className={cn(
        "group inline-flex h-11 shrink-0 items-center justify-between gap-2.5 border-[length:var(--border)] border-line bg-surface px-3 text-xs font-extrabold font-wide uppercase tracking-[0.06em] text-fg fx-transition-fast hover:border-neon hover:fx-glow-soft disabled:opacity-45 disabled:pointer-events-none",
        className,
      )}
    >
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        {icon && (
          <span className="inline-flex h-4 w-4 items-center justify-center shrink-0">
            {icon}
          </span>
        )}
        <span>{label}</span>
      </span>
      <span
        aria-hidden="true"
        className="inline-flex w-11 shrink-0 items-center justify-center bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase tabular-nums text-fg-dim fx-transition-fast group-data-[state=on]:bg-orange group-data-[state=on]:text-on-orange"
      >
        <span className="group-data-[state=on]:hidden">{offLabel}</span>
        <span className="hidden group-data-[state=on]:inline">{onLabel}</span>
      </span>
    </RadixToggle.Root>
  );
}
