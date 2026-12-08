import { Package } from "lucide-react";
import { useState } from "react";
import { Badge } from "../../ui";

type IconSize = "small" | "medium";

const sizes = {
  small: "size-[var(--space-3)]",
  medium: "size-[var(--space-6)]",
};

function IconImage({
  id,
  name,
  size,
}: {
  id: string;
  name: string;
  size: IconSize;
}) {
  const [unavailable, setUnavailable] = useState(false);
  const pixels = size === "small" ? 24 : 48;
  if (unavailable) {
    return (
      <Badge
        role="img"
        aria-label={`Kein Bild für ${name} verfügbar`}
        className={`${sizes[size]} p-0`}
      >
        <Package aria-hidden="true" size={size === "small" ? 16 : 24} />
      </Badge>
    );
  }
  return (
    <img
      alt={`Symbol für ${name}`}
      className={`${sizes[size]} shrink-0 object-contain`}
      width={pixels}
      height={pixels}
      loading="lazy"
      src={`/planer/${encodeURIComponent(id)}.webp`}
      onError={() => setUnavailable(true)}
    />
  );
}

export function ItemIcon({
  id,
  name,
  size = "small",
}: {
  id: string;
  name: string;
  size?: IconSize;
}) {
  return <IconImage key={id} id={id} name={name} size={size} />;
}
