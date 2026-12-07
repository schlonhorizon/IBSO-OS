import { ToggleGroup } from "radix-ui";
import { cn } from "./cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onValueChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const columnsClass =
    options.length === 4
      ? "grid-cols-2 sm:grid-cols-4"
      : options.length > 4
        ? "grid-cols-2 sm:grid-cols-none sm:grid-flow-col sm:auto-cols-fr"
        : options.length === 3
          ? "grid-cols-1 sm:grid-cols-3"
          : options.length === 2
            ? "grid-cols-2"
            : "grid-cols-1";

  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      aria-label={ariaLabel}
      onValueChange={(next) => {
        if (next) {
          onValueChange(next as T);
        }
      }}
      className={cn(
        "grid w-full gap-[var(--border)] border-[length:var(--border)] border-line bg-line",
        columnsClass,
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className="min-w-0 wrap-anywhere bg-surface px-2 py-2.5 text-center text-xs font-extrabold font-wide uppercase tracking-[0.06em] text-fg-dim fx-transition-fast hover:bg-hover hover:text-fg data-[state=on]:bg-strong data-[state=on]:text-bg data-[state=on]:hover:bg-strong data-[state=on]:hover:text-bg disabled:opacity-45 disabled:pointer-events-none sm:px-3"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
