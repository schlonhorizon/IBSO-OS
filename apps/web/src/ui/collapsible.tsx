import { ChevronRight } from "lucide-react";
import { Collapsible as RadixCollapsible } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export const Collapsible = RadixCollapsible.Root;
export const CollapsibleContent = RadixCollapsible.Content;

export type CollapsibleTriggerVariant = "heading" | "bar";

export interface CollapsibleTriggerProps
  extends ComponentPropsWithoutRef<typeof RadixCollapsible.Trigger> {
  variant?: CollapsibleTriggerVariant;
  hideChevron?: boolean;
}

const variantClasses: Record<CollapsibleTriggerVariant, string> = {
  heading:
    "flex min-w-0 flex-1 items-start gap-2 text-left text-fg fx-transition-fast hover:text-accent",
  bar: "flex w-full min-w-0 items-center gap-3 border-l-[length:var(--stripe)] border-l-orange bg-surface-2 px-3 py-2.5 text-left text-fg fx-transition-fast hover:bg-hover",
};

export function CollapsibleTrigger({
  variant = "heading",
  hideChevron = false,
  className,
  children,
  ...props
}: CollapsibleTriggerProps) {
  return (
    <RadixCollapsible.Trigger
      className={cn(
        "group cursor-pointer select-none focus-visible:outline-[length:var(--border)] focus-visible:outline-offset-2 focus-visible:outline-blue disabled:pointer-events-none disabled:opacity-45",
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {!hideChevron && (
        <ChevronRight
          aria-hidden="true"
          strokeWidth={2.5}
          className={cn(
            "shrink-0 text-accent fx-transition-fast group-data-[state=open]:rotate-90",
            variant === "heading" ? "mt-1 h-5 w-5" : "h-4 w-4",
          )}
        />
      )}
      {children}
    </RadixCollapsible.Trigger>
  );
}
