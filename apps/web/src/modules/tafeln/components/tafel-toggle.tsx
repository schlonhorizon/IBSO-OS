import { Monitor, MonitorOff } from "lucide-react";
import { Button, cn } from "../../../ui";
import { useTafeln } from "../state";

export function TafelToggle() {
  const { enabled, setEnabled } = useTafeln();

  return (
    <Button
      size="icon"
      variant="ghost"
      onClick={() => setEnabled(!enabled)}
      aria-pressed={enabled}
      aria-label="Tafeln an/aus"
      title="Tafeln an/aus"
      className={cn("tafel-toggle", !enabled && "text-fg-dim")}
    >
      {enabled ? (
        <Monitor className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
      ) : (
        <MonitorOff className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
      )}
    </Button>
  );
}
