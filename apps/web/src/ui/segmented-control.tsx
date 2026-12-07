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
        "inline-flex w-full border-[length:var(--border)] border-line bg-surface",
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className="flex-1 basis-0 border-l-[length:var(--border)] border-line first:border-l-0 px-3 py-2.5 text-center text-xs font-extrabold font-wide uppercase tracking-[0.06em] text-fg-dim fx-transition-fast hover:bg-hover hover:text-fg data-[state=on]:bg-strong data-[state=on]:text-bg data-[state=on]:hover:bg-strong data-[state=on]:hover:text-bg disabled:opacity-45 disabled:pointer-events-none"
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
