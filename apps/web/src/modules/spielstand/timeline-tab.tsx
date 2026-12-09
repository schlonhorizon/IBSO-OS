import { EmptyState } from "../../ui";

/** Platzhalter bis zur Zeitverlauf-Auswertung (eigener Auftrag, #107). */
export function TimelineTab({ count }: { count: number }) {
  return (
    <EmptyState
      title="Ab zwei Spielständen verfügbar"
      description={
        count < 2
          ? `Im Archiv liegt ${count === 1 ? "ein Spielstand" : "noch kein Spielstand"}. Jeder weitere Upload nach einer Sitzung wird ein Messpunkt für den Zeitverlauf.`
          : `Im Archiv liegen ${count} Spielstände. Die Auswertung des Zeitverlaufs folgt in einem eigenen Auftrag.`
      }
    />
  );
}
