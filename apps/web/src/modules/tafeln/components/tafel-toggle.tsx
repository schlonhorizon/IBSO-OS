import { Presentation } from "lucide-react";
import { Toggle } from "../../../ui";
import { useTafeln } from "../state";

export function TafelToggle() {
  const { enabled, setEnabled } = useTafeln();

  return (
    <Toggle
      label="Werbung"
      onLabel="An"
      offLabel="Aus"
      title="Tafeln ein- oder ausblenden"
      pressed={enabled}
      onPressedChange={setEnabled}
      icon={
        <Presentation
          className="h-4 w-4"
          strokeWidth={2.25}
          aria-hidden="true"
        />
      }
      className="tafel-toggle w-[var(--tafel-toggle-width)]"
    />
  );
}
