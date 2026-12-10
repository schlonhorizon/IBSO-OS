import { Package } from "lucide-react";
import { useState } from "react";
import { Badge } from "./badge";
import { cn } from "./cn";

export type ItemIconSize = "small" | "medium";

const sizes: Record<ItemIconSize, string> = {
  small: "size-[var(--space-3)]",
  medium: "size-[var(--space-6)]",
};

export interface ItemIconProps {
  /** Bild-URL des Gegenstands. Der Baustein kennt keinen Katalog. */
  src: string;
  /** Anzeigename, wird für die Bildbeschreibung verwendet. */
  name: string;
  size?: ItemIconSize;
  className?: string;
}

function IconImage({ src, name, size, className }: Required<ItemIconProps>) {
  const [unavailable, setUnavailable] = useState(false);
  const pixels = size === "small" ? 24 : 48;
  if (unavailable) {
    return (
      <Badge
        role="img"
        aria-label={`Kein Bild für ${name} verfügbar`}
        className={cn(sizes[size], "p-0", className)}
      >
        <Package aria-hidden="true" size={size === "small" ? 16 : 24} />
      </Badge>
    );
  }
  return (
    <img
      alt={`Symbol für ${name}`}
      className={cn(sizes[size], "shrink-0 object-contain", className)}
      width={pixels}
      height={pixels}
      loading="lazy"
      src={src}
      onError={() => setUnavailable(true)}
    />
  );
}

/** Gegenstandsbild mit Platzhalter, wenn das Bild fehlt. */
export function ItemIcon({
  src,
  name,
  size = "small",
  className = "",
}: ItemIconProps) {
  // Ein neues Bild setzt den Fehlerzustand zurück.
  return (
    <IconImage
      key={src}
      src={src}
      name={name}
      size={size}
      className={className}
    />
  );
}
