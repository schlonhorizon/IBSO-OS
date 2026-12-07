import { Check, ChevronDown } from "lucide-react";
import { Select as RadixSelect } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";
import { mergeDescribedBy, useFieldContext } from "./field";

export function Select({
  required,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Root>) {
  const field = useFieldContext();

  return <RadixSelect.Root required={required ?? field?.required} {...props} />;
}
export const SelectGroup = RadixSelect.Group;
export const SelectValue = RadixSelect.Value;

export function SelectTrigger({
  className,
  children,
  "aria-describedby": ariaDescribedBy,
  "aria-errormessage": ariaErrorMessage,
  "aria-invalid": ariaInvalid,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Trigger>) {
  const field = useFieldContext();

  return (
    <RadixSelect.Trigger
      aria-invalid={ariaInvalid ?? (field?.invalid || undefined)}
      aria-describedby={mergeDescribedBy(ariaDescribedBy, field?.describedBy)}
      aria-errormessage={ariaErrorMessage ?? field?.errorId}
      className={cn(
        "flex w-full min-w-0 items-center justify-between gap-2 border-[length:var(--border)] border-line bg-input px-3 py-2.5 text-left text-base text-fg fx-transition-fast focus-visible:outline-none focus-visible:border-blue focus-visible:fx-glow-focus data-[placeholder]:text-fg-faint aria-[invalid=true]:border-danger disabled:opacity-45 disabled:cursor-not-allowed [&>span]:min-w-0 [&>span]:truncate",
        className,
      )}
      {...props}
    >
      {children}
      <RadixSelect.Icon asChild>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-accent"
          strokeWidth={2.5}
          aria-hidden="true"
        />
      </RadixSelect.Icon>
    </RadixSelect.Trigger>
  );
}

export function SelectContent({
  className,
  children,
  position = "popper",
  sideOffset = 4,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Content>) {
  return (
    <RadixSelect.Portal>
      <RadixSelect.Content
        position={position}
        sideOffset={sideOffset}
        className={cn(
          "z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] max-w-[var(--radix-popper-available-width)] overflow-hidden border-[length:var(--border)] border-strong bg-surface text-fg fx-shadow-hard fx-enter",
          className,
        )}
        {...props}
      >
        <RadixSelect.Viewport className="p-1">{children}</RadixSelect.Viewport>
      </RadixSelect.Content>
    </RadixSelect.Portal>
  );
}

export function SelectLabel({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Label>) {
  return (
    <RadixSelect.Label
      className={cn(
        "wrap-anywhere px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-faint",
        className,
      )}
      {...props}
    />
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Item>) {
  return (
    <RadixSelect.Item
      className={cn(
        "relative flex w-full cursor-pointer select-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold wrap-anywhere text-fg outline-none fx-transition-fast data-[highlighted]:bg-hover data-[highlighted]:text-accent data-[state=checked]:font-extrabold data-[disabled]:opacity-45 data-[disabled]:pointer-events-none",
        className,
      )}
      {...props}
    >
      <RadixSelect.ItemText>{children}</RadixSelect.ItemText>
      <RadixSelect.ItemIndicator>
        <Check
          className="h-4 w-4 shrink-0 text-accent"
          strokeWidth={2.75}
          aria-hidden="true"
        />
      </RadixSelect.ItemIndicator>
    </RadixSelect.Item>
  );
}

export function SelectSeparator({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixSelect.Separator>) {
  return (
    <RadixSelect.Separator
      className={cn("my-1 h-px bg-line-soft", className)}
      {...props}
    />
  );
}
