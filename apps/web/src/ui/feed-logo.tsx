import type { SVGProps } from "react";
import { cn } from "./cn";

export type FeedLogoProps = Omit<SVGProps<SVGSVGElement>, "children">;

/**
 * Kleines Feed-Symbol: drei versetzte Beitragsbalken und ein „Live“-Punkt.
 * Die Balken folgen `currentColor`, der Punkt nutzt den Akzent-Token.
 * Der Punkt pulsiert beim Hover eines umgebenden `group`-Elements kurz,
 * ohne das Layout zu verschieben (nur Deckkraft und Skalierung im SVG).
 */
export function FeedLogo({ className, ...props }: FeedLogoProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("h-4 w-4 shrink-0", className)}
      {...props}
    >
      <rect x="2" y="3" width="10" height="3" fill="currentColor" />
      <rect x="6" y="8.5" width="12" height="3" fill="currentColor" />
      <rect x="2" y="14" width="9" height="3" fill="currentColor" />
      <rect
        x="14"
        y="2"
        width="4"
        height="4"
        data-feed-logo-dot=""
        className="origin-center fill-orange [transform-box:fill-box] group-hover:fx-pulse group-focus-visible:fx-pulse"
      />
    </svg>
  );
}
