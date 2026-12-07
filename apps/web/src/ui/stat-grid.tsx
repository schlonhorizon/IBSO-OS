import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "./cn";

export interface StatGridProps extends ComponentPropsWithoutRef<"div"> {
  columns?: 2 | 3 | 4;
}

const columnClasses: Record<NonNullable<StatGridProps["columns"]>, string> = {
  2: "grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
};

export function StatGrid({ columns = 4, className, ...props }: StatGridProps) {
  return (
    <div
      className={cn(
        "grid gap-[var(--border)] border-[length:var(--border)] border-line bg-line",
        columnClasses[columns],
        className,
      )}
      {...props}
    />
  );
}

export type StatItemVariant = "display" | "mono" | "label";

export interface StatItemProps extends ComponentPropsWithoutRef<"div"> {
  label: string;
  value: ReactNode;
  variant?: StatItemVariant;
}

const valueVariantClasses: Record<StatItemVariant, string> = {
  display: "font-sans text-3xl font-black font-wider leading-none tabular-nums",
  mono: "font-mono text-2xl font-bold leading-none tabular-nums",
  label: "text-sm font-extrabold font-wide uppercase leading-tight",
};

export function StatItem({
  label,
  value,
  variant = "display",
  className,
  ...props
}: StatItemProps) {
  return (
    <div
      className={cn("min-w-0 bg-surface p-[var(--space-2)]", className)}
      {...props}
    >
      <div
        className={cn("wrap-anywhere text-fg", valueVariantClasses[variant])}
      >
        {value}
      </div>
      <div className="mt-[var(--space-1)] wrap-anywhere text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
        {label}
      </div>
    </div>
  );
}
