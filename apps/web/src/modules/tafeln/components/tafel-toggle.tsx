import { Monitor, MonitorOff } from "lucide-react";
import { cn } from "../../../ui";
import { useTafeln } from "../state";

export function TafelToggle() {
  const { enabled, setEnabled } = useTafeln();

  return (
    <button
      type="button"
      onClick={() => setEnabled(!enabled)}
      aria-pressed={enabled}
      aria-label="Tafeln an/aus"
      title="Tafeln an/aus"
      className={cn(
        "tafel-toggle inline-flex h-11 w-11 shrink-0 items-center justify-center border-[length:var(--border)] border-line bg-transparent fx-transition-fast hover:border-neon hover:fx-glow-soft",
        enabled ? "text-fg" : "text-fg-dim",
      )}
    >
      {enabled ? (
        <Monitor className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
      ) : (
        <MonitorOff className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
      )}
    </button>
  );
}
