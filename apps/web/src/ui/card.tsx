import { Slot } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export interface CardProps extends ComponentPropsWithoutRef<"div"> {
  interactive?: boolean;
  asChild?: boolean;
}

export function Card({
  interactive = false,
  asChild = false,
  className,
  ...props
}: CardProps) {
  const Comp = asChild ? Slot.Root : "div";

  return (
    <Comp
      className={cn(
        "block min-w-0 bg-surface text-fg border-[length:var(--border)] border-line p-[var(--space-2)] sm:p-[var(--space-3)]",
        interactive &&
          "no-underline hover:no-underline fx-transition hover:fx-lift hover:border-strong hover:fx-shadow-hard focus-visible:fx-glow-focus",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "mb-[var(--space-2)] flex flex-wrap items-start justify-between gap-[var(--space-2)] border-b border-line-soft pb-[var(--space-1)]",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<"h3">) {
  return (
    <h3
      className={cn(
        "min-w-0 wrap-anywhere text-lg font-black font-wide uppercase tracking-[0.02em] leading-tight text-fg",
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<"p">) {
  return <p className={cn("mt-1 text-sm text-fg-dim", className)} {...props} />;
}

export function CardContent({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div className={cn("space-y-[var(--space-2)]", className)} {...props} />
  );
}

export function CardFooter({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "mt-[var(--space-3)] flex flex-wrap items-center gap-[var(--space-2)] border-t border-line-soft pt-[var(--space-2)]",
        className,
      )}
      {...props}
    />
  );
}
