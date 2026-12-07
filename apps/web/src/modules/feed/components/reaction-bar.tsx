import {
  FEED_REACTION_LABELS,
  type FeedReactionSummary,
  type FeedReactionType,
} from "@ibso/shared";
import { AlertTriangle, Cable, CheckCircle2, Snowflake } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { cn } from "../../../ui";

const REACTION_ICONS: Record<
  FeedReactionType,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  normgerecht: CheckCircle2,
  abweichung: AlertTriangle,
  spaghetti: Cable,
  rudolf_schmilzt: Snowflake,
};

export interface ReactionBarProps {
  reactions: readonly FeedReactionSummary[];
  pendingType?: FeedReactionType | null;
  onToggle: (type: FeedReactionType) => void;
}

export function ReactionBar({
  reactions,
  pendingType = null,
  onToggle,
}: ReactionBarProps) {
  return (
    <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
      <legend className="sr-only">Reaktionen</legend>
      {reactions.map((reaction) => {
        const Icon = REACTION_ICONS[reaction.type];
        const label = FEED_REACTION_LABELS[reaction.type];
        const reactorNames =
          reaction.reactors.length > 0
            ? `${label}: ${reaction.reactors.map((r) => r.name).join(", ")}`
            : label;
        const isPending = pendingType === reaction.type;

        return (
          <button
            key={reaction.type}
            type="button"
            aria-pressed={reaction.reactedByMe}
            aria-label={
              reaction.count > 0 ? `${label} (${reaction.count})` : label
            }
            title={reactorNames}
            disabled={isPending}
            onClick={() => onToggle(reaction.type)}
            className={cn(
              "inline-flex min-h-8 max-w-full items-center gap-1.5 border-[length:var(--border-mid)] px-2.5 py-1 text-xs font-bold leading-none select-none fx-transition-fast disabled:opacity-45 disabled:pointer-events-none",
              reaction.reactedByMe
                ? "border-orange bg-orange text-on-orange hover:border-neon"
                : "border-line bg-surface-2 text-fg hover:border-strong hover:fx-nudge",
            )}
          >
            <Icon
              className="h-3.5 w-3.5 shrink-0"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            <span className="wrap-anywhere">{label}</span>
            {reaction.count > 0 && (
              <span className="font-mono text-[11px] font-extrabold tabular-nums">
                {reaction.count}
              </span>
            )}
          </button>
        );
      })}
    </fieldset>
  );
}
