import { cn } from "../ui";
import {
  formatMainframeDetail,
  MAINFRAME_NODE,
  type MainframeState,
  useMainframeStatus,
} from "./mainframe";

export interface MainframeStatusProps {
  overrideState?: MainframeState;
  className?: string;
}

const PULSE_BARS = [
  { id: "pulse-1", delay: "fx-delay-1" },
  { id: "pulse-2", delay: "fx-delay-2" },
  { id: "pulse-3", delay: "fx-delay-3" },
] as const;

export function MainframeStatus({
  overrideState,
  className,
}: MainframeStatusProps) {
  const live = useMainframeStatus();
  const state = overrideState ?? live.state;
  const detail = formatMainframeDetail(state);

  const isConnected = state.status === "connected";
  const isDisconnected = state.status === "disconnected";

  return (
    <aside
      aria-label="Mainframe-Verbindung"
      data-theme="dark"
      className={cn(
        "fixed right-4 bottom-4 z-30 flex h-[var(--mainframe-height-compact)] w-[var(--mainframe-width-compact)] max-w-[calc(100vw-var(--space-4))] items-center gap-2.5 border-[length:var(--border-mid)] bg-black px-3 text-white sm:h-[var(--mainframe-height)] sm:w-[var(--mainframe-width)]",
        isDisconnected
          ? "border-danger fx-glow-danger"
          : isConnected
            ? "border-line"
            : "border-orange",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-2 w-2 shrink-0",
          isConnected
            ? "bg-success fx-glow-success"
            : isDisconnected
              ? "bg-danger fx-glow-danger fx-blink"
              : "bg-orange",
        )}
      />

      <span
        aria-hidden="true"
        className="flex h-3.5 shrink-0 items-end gap-[var(--pulse-gap)]"
      >
        {PULSE_BARS.map((bar) => (
          <span
            key={bar.id}
            className={cn(
              "h-full w-[var(--pulse-bar-width)]",
              isConnected
                ? cn("bg-success fx-pulse-bar", bar.delay)
                : isDisconnected
                  ? "h-1 bg-danger opacity-60"
                  : cn("bg-orange fx-pulse-bar", bar.delay),
            )}
          />
        ))}
      </span>

      <output
        aria-live="polite"
        className={cn(
          "flex min-w-0 flex-col font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.06em] tabular-nums sm:flex-row sm:items-center",
          isDisconnected ? "text-danger" : "text-white",
        )}
      >
        <span className="whitespace-nowrap">MAINFRAME {MAINFRAME_NODE}</span>
        <span className="sr-only sm:not-sr-only sm:px-1.5"> · </span>
        <span className="whitespace-nowrap">{detail}</span>
      </output>
    </aside>
  );
}
