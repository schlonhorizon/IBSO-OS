import type { CapacityWarning, Werk, WerkRecipe } from "@ibso/shared";
import { Link } from "react-router";
import { Button, Panel } from "../../ui";
import type { SavedPlan } from "./api";

/** Werk, für das der Planer gerade plant (`/planer?werk=<id>`). */
export interface WerkContext {
  id: number;
  name: string;
  /** Angehängte, geladene Planung: Speichern aktualisiert sie. */
  planId?: number;
  generationMw?: number;
}

/** Ergebnis von „Im Werk speichern“. */
export interface WerkSaveResult {
  plan: SavedPlan;
  warnings: CapacityWarning[];
  /** Der Plan gehörte einem anderen Profil und wurde als eigene Kopie angelegt. */
  copied: boolean;
}

export function parseId(value: string | null) {
  return value && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : undefined;
}

export function WerkContextBar({
  werk,
  recipe,
  loading,
  error,
  loadedPlanId,
  saved,
  onLoadPlan,
}: {
  werk?: Werk;
  recipe?: WerkRecipe;
  loading: boolean;
  error?: string;
  loadedPlanId?: number;
  saved?: WerkSaveResult;
  onLoadPlan: (planId: number) => void;
}) {
  const attached = recipe?.plan;
  return (
    <Panel
      accent="blue"
      aria-label="Werk-Kontext"
      className="grid gap-[var(--space-1)] p-[var(--space-2)]"
    >
      {werk ? (
        <p className="wrap-anywhere font-bold">
          Planung für Werk „{werk.name}“
        </p>
      ) : loading ? (
        <p className="text-fg-dim">Werk wird geladen …</p>
      ) : (
        <p className="text-danger wrap-anywhere" role="alert">
          {error ?? "Das Werk konnte nicht geladen werden."} Der Planer rechnet
          ohne Werk weiter.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-[var(--space-1)]">
        {werk && (
          <Button size="sm" asChild>
            <Link to={`/werke/${werk.id}`}>Zum Werk</Link>
          </Button>
        )}
        <Button size="sm" variant="ghost" asChild>
          <Link to="/planer">Ohne Werk planen</Link>
        </Button>
      </div>
      {werk && attached && attached.id !== loadedPlanId && (
        <p className="flex flex-wrap items-center gap-[var(--space-1)] text-sm wrap-anywhere">
          Am Werk hängt die Planung „{attached.title}“.
          <Button size="sm" onClick={() => onLoadPlan(attached.id)}>
            Angehängte Planung laden
          </Button>
        </p>
      )}
      {werk && !attached && loadedPlanId === undefined && (
        <p className="text-sm text-fg-dim">
          Am Werk hängt noch keine Planung. „Im Werk speichern“ legt sie an und
          überträgt Stufen, Eingänge, Ausgänge und Strom.
        </p>
      )}
      {saved && (
        <div className="grid gap-[var(--space-1)] border-t border-line pt-[var(--space-1)]">
          <p role="status" className="wrap-anywhere">
            „{saved.plan.name}“ ist im Werk gespeichert.
            {saved.copied &&
              " Der Plan gehört einem anderen Profil und wurde deshalb als eigene Kopie angelegt."}
          </p>
          {saved.warnings.length > 0 && (
            <ul className="grid gap-[var(--space-1)]" aria-label="Warnungen">
              {saved.warnings.map((warning) => (
                <li
                  key={warning.message}
                  role="status"
                  className="wrap-anywhere font-bold text-danger"
                >
                  {warning.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}
