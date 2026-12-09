import type { ReactNode } from "react";
import { EmptyState } from "../../ui";
import type { ArchivedSave } from "./api";
import type { Stats } from "./derive";

/** Zeigt den Inhalt nur, wenn zum Spielstand eine Statistik erfasst wurde (Altbestand hat keine). */
export function StatsGate({
  save,
  children,
}: {
  save: ArchivedSave;
  children: (stats: Stats) => ReactNode;
}) {
  if (!save.stats)
    return (
      <EmptyState
        title="Keine Statistik"
        description="Für diesen Altbestand wurde keine Statistik erfasst. Ein erneuter Upload derselben Datei ergänzt sie nicht; lade einen neueren Spielstand hoch."
      />
    );
  return <>{children(save.stats)}</>;
}
