import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export interface PanelProps extends ComponentPropsWithoutRef<"section"> {
  accent?: "none" | "orange" | "blue";
}

const accentClasses: Record<NonNullable<PanelProps["accent"]>, string> = {
  none: "",
  orange: "border-l-[length:var(--stripe)] border-l-orange",
  blue: "border-l-[length:var(--stripe)] border-l-blue",
};

export function Panel({ accent = "none", className, ...props }: PanelProps) {
  return (
    <section
      className={cn(
        "min-w-0 bg-surface text-fg border-[length:var(--border)] border-line p-6",
        accentClasses[accent],
        className,
      )}
      {...props}
    />
  );
}

export function PanelHeader({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "mb-5 flex flex-wrap items-baseline justify-between gap-4 border-b-[length:var(--border)] border-line pb-3",
        className,
      )}
      {...props}
    />
  );
}

export function PanelTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<"h2">) {
  return (
    <h2
      className={cn(
        "min-w-0 wrap-anywhere text-xl font-black font-wider uppercase tracking-[-0.01em] leading-tight text-fg",
        className,
      )}
      {...props}
    />
  );
}
