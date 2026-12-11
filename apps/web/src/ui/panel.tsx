import type { LucideIcon } from "lucide-react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "./cn";

export interface PanelProps extends ComponentPropsWithoutRef<"section"> {
  accent?: "none" | "orange" | "blue";
}

/** Der Streifen ist dicker als der Rand; der Innenabstand gleicht das aus, damit der Inhalt auf derselben Kante wie bei Karten ohne Akzent beginnt. */
const accentClasses: Record<NonNullable<PanelProps["accent"]>, string> = {
  none: "",
  orange:
    "border-l-[length:var(--stripe)] border-l-orange pl-[calc(var(--space-2)+var(--border)-var(--stripe))] sm:pl-[calc(var(--space-3)+var(--border)-var(--stripe))]",
  blue: "border-l-[length:var(--stripe)] border-l-blue pl-[calc(var(--space-2)+var(--border)-var(--stripe))] sm:pl-[calc(var(--space-3)+var(--border)-var(--stripe))]",
};

export function Panel({ accent = "none", className, ...props }: PanelProps) {
  return (
    <section
      className={cn(
        "min-w-0 bg-surface text-fg border-[length:var(--border)] border-line p-[var(--space-2)] sm:p-[var(--space-3)]",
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
        "mb-[var(--space-2)] flex flex-wrap items-baseline justify-between gap-[var(--space-2)] border-b-[length:var(--border)] border-line pb-[var(--space-1)]",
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

export interface WidgetPanelProps
  extends Omit<PanelProps, "title" | "aria-labelledby"> {
  /** Symbol der Kopfzeile (lucide). */
  icon: LucideIcon;
  title: ReactNode;
  /** Id der Überschrift; gesetzt, benennt sie auch die Karte (`aria-labelledby`). */
  titleId?: string;
  /** Optionaler Zusatz rechts in der Kopfzeile, z. B. ein Badge. */
  badge?: ReactNode;
}

/**
 * Karte der Hub-Startseite: volle Höhe, einheitlicher Innenabstand und
 * Kopfzeile aus Symbol, Titel und optionalem Zusatz mit Trennlinie.
 */
export function WidgetPanel({
  icon: Icon,
  title,
  titleId,
  badge,
  className,
  children,
  ...props
}: WidgetPanelProps) {
  return (
    <Panel
      aria-labelledby={titleId}
      data-hub-card=""
      className={cn("h-full", className)}
      {...props}
    >
      <PanelHeader>
        <div className="flex items-center gap-2">
          <Icon
            className="h-5 w-5 text-accent"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <PanelTitle id={titleId}>{title}</PanelTitle>
        </div>
        {badge}
      </PanelHeader>
      {children}
    </Panel>
  );
}
