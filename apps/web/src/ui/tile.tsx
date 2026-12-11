import { Slot } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export type TileAccent = "orange" | "blue" | "neutral";
export type TileVariant = "default" | "empty";

export interface TileProps extends ComponentPropsWithoutRef<"div"> {
  accent?: TileAccent;
  variant?: TileVariant;
  asChild?: boolean;
}

const accentClasses: Record<TileAccent, string> = {
  orange: "before:bg-orange",
  blue: "before:bg-blue",
  neutral: "before:bg-line",
};

export function Tile({
  accent = "orange",
  variant = "default",
  asChild = false,
  className,
  ...props
}: TileProps) {
  const Comp = asChild ? Slot.Root : "div";

  if (variant === "empty") {
    return (
      <Comp
        className={cn(
          "flex w-full min-w-0 items-center justify-center gap-2 border-[length:var(--border)] border-dashed border-line bg-transparent p-[var(--space-2)] text-center font-mono text-sm font-bold text-fg-faint no-underline hover:no-underline fx-transition hover:border-orange hover:text-accent hover:fx-glow-soft",
          className,
        )}
        {...props}
      />
    );
  }

  return (
    <Comp
      className={cn(
        "relative block min-w-0 bg-tile text-tile-ink border-[length:var(--border)] border-tile-frame outline-[length:var(--border)] outline-solid outline-line p-[var(--space-2)] pl-[calc(var(--space-2)+var(--stripe))] no-underline hover:no-underline fx-transition hover:fx-lift hover:outline-neon hover:fx-glow before:content-[''] before:absolute before:inset-y-0 before:left-0 before:w-[var(--stripe)]",
        accentClasses[accent],
        className,
      )}
      {...props}
    />
  );
}

export function TileCode({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn("font-mono text-[15px] font-bold text-accent", className)}
      {...props}
    />
  );
}

export interface TileTitleProps extends ComponentPropsWithoutRef<"div"> {
  /** Lange Wörter dürfen mitten im Wort umbrechen (Standard). Der Hub schaltet das ab. */
  breakAnywhere?: boolean;
}

export function TileTitle({
  className,
  breakAnywhere = true,
  ...props
}: TileTitleProps) {
  return (
    <div
      className={cn(
        "mt-1 mb-2.5 text-[17px] font-extrabold font-wide leading-snug text-tile-ink",
        breakAnywhere && "wrap-anywhere",
        className,
      )}
      {...props}
    />
  );
}

export function TileMeta({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-tile-dim",
        className,
      )}
      {...props}
    />
  );
}
