import {
  WERK_STATUS_LABELS,
  WERK_STATUSES,
  type WerkStatus,
} from "@ibso/shared";
import { Factory } from "lucide-react";
import { Badge, type BadgeVariant, cn } from "../../ui";

const variants: Record<WerkStatus, BadgeVariant> = {
  geplant: "draft",
  im_bau: "accent",
  in_betrieb: "valid",
  stillgelegt: "neutral",
};

export { WERK_STATUS_LABELS, WERK_STATUSES };

export function WerkStatusBadge({ status }: { status: WerkStatus }) {
  return (
    <Badge variant={variants[status]} fixedWidth="status">
      {WERK_STATUS_LABELS[status]}
    </Badge>
  );
}

/** Titelbild oder neutraler Platzhalter im festen Seitenverhältnis. */
export function WerkImage({
  name,
  imageUrl,
  className,
}: {
  name: string;
  imageUrl: string | null;
  className?: string;
}) {
  const frame = cn(
    "relative aspect-video w-full overflow-hidden border-[length:var(--border-mid)] border-line bg-surface-2",
    className,
  );
  if (imageUrl) {
    return (
      <div className={frame}>
        <img
          src={imageUrl}
          alt={`Titelbild von ${name}`}
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
    );
  }
  return (
    <div
      className={cn(frame, "flex flex-col items-center justify-center gap-2")}
      role="img"
      aria-label={`Kein Titelbild für ${name} hinterlegt`}
    >
      <Factory className="size-10 text-fg-faint" aria-hidden="true" />
      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-fg-faint">
        Kein Titelbild
      </span>
    </div>
  );
}

export function formatStamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
