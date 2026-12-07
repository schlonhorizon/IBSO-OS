import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export type BadgeVariant =
  | "draft"
  | "valid"
  | "withdrawn"
  | "neutral"
  | "accent";

export type BadgeFixedWidth = boolean | "compact" | "status";

export interface BadgeProps extends ComponentPropsWithoutRef<"span"> {
  variant?: BadgeVariant;
  fixedWidth?: BadgeFixedWidth;
}

const variantClasses: Record<BadgeVariant, string> = {
  draft: "border-fg-dim text-fg-dim bg-transparent",
  valid: "border-blue bg-blue text-on-blue",
  withdrawn: "border-danger text-danger bg-transparent line-through",
  neutral: "border-line bg-surface-2 text-fg",
  accent: "border-orange bg-orange text-on-orange",
};

function getFixedWidthClass(fixedWidth: BadgeFixedWidth | undefined): string {
  if (fixedWidth === "compact") {
    return "min-w-[var(--badge-compact-width)]";
  }
  if (fixedWidth === true || fixedWidth === "status") {
    return "min-w-[var(--badge-status-width)]";
  }
  return "";
}

export const STATUS_BADGE_LABEL: Record<
  "draft" | "valid" | "withdrawn",
  string
> = {
  draft: "Entwurf",
  valid: "Gültig",
  withdrawn: "Zurückgezogen",
};

export function Badge({
  variant = "neutral",
  fixedWidth = false,
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center border-[length:var(--border-mid)] px-2 py-1 text-[10px] font-extrabold font-wide uppercase tracking-[0.1em] leading-none whitespace-nowrap",
        variantClasses[variant],
        getFixedWidthClass(fixedWidth),
        className,
      )}
      {...props}
    />
  );
}
