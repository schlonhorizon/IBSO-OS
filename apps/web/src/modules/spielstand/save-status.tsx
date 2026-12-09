import { useNavigate, useSearchParams } from "react-router";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import {
  Badge,
  Field,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import { saveAge } from "./derive";

export interface ArchiveSummary {
  id: number;
  fileName: string;
  savedAt: string;
  sessionName: string;
  playDurationSeconds: number;
}

/** Zeigt gut sichtbar, von wann der angezeigte Stand ist, und lässt den Stand wählen. */
export function SaveStatus({
  saves,
  selected,
  now = Date.now(),
}: {
  saves: ReadonlyArray<ArchiveSummary>;
  selected: ArchiveSummary;
  now?: number;
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const age = saveAge(selected.savedAt, now);
  const newest = saves[0]?.id === selected.id;

  return (
    <Panel
      accent={age.stale ? "orange" : "blue"}
      className="grid min-w-0 gap-[var(--space-2)] p-[var(--space-2)] md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-start"
    >
      <div className="grid min-w-0 gap-[var(--space-1)]">
        <div className="text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
          Stand des Spielstands
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-[var(--space-2)] gap-y-1">
          <time
            dateTime={selected.savedAt}
            className="font-mono text-2xl font-bold tabular-nums"
          >
            {saveDateTime.format(new Date(selected.savedAt))}
          </time>
          <Badge variant={age.stale ? "accent" : "neutral"}>{age.text}</Badge>
          {!newest && <Badge variant="draft">Nicht der neueste</Badge>}
        </div>
        <p className="wrap-anywhere text-sm text-fg-dim">
          {selected.fileName} · {selected.sessionName} ·{" "}
          {formatPlayTime(selected.playDurationSeconds)}
        </p>
        {age.stale && (
          <p role="status" className="text-sm font-bold text-accent">
            Seit {age.days} Tagen kein neuer Stand. Nach der Sitzung bitte den
            Spielstand hochladen.
          </p>
        )}
      </div>
      <Field label="Angezeigter Spielstand" htmlFor="save-picker">
        <Select
          value={String(selected.id)}
          onValueChange={(id) =>
            navigate({
              pathname: `/spielstand/${id}`,
              search: params.toString() ? `?${params}` : "",
            })
          }
        >
          <SelectTrigger id="save-picker">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {saves.map((save) => (
              <SelectItem key={save.id} value={String(save.id)}>
                {saveDateTime.format(new Date(save.savedAt))} · {save.fileName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </Panel>
  );
}
