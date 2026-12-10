import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { Link } from "react-router";
import {
  ErrorState,
  Field,
  LoadingState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import {
  type ArchiveEntry,
  applyArchivedSave,
  archiveKey,
  fetchArchive,
  messageFor,
  progressKey,
} from "./api";

const savedAt = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function playTime(seconds: number) {
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
}

/** „RECO6 · 07.12.2026, 20:47 · 45 h 0 min“, der aktive Stand mit Zusatz „(aktiv)“. */
export function archiveEntryLabel(
  save: Pick<ArchiveEntry, "sessionName" | "savedAt" | "playDurationSeconds">,
  active: boolean,
) {
  return `${save.sessionName}${active ? " (aktiv)" : ""} · ${savedAt.format(new Date(save.savedAt))} · ${playTime(save.playDurationSeconds)}`;
}

export function ArchiveList({ activeId }: { activeId?: number }) {
  const selectId = useId();
  const client = useQueryClient();
  const archive = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
  });
  const select = useMutation({
    mutationFn: applyArchivedSave,
    onSuccess: (progress) => {
      client.setQueryData(progressKey, progress);
      return client.invalidateQueries({ queryKey: progressKey });
    },
  });

  return (
    <div className="grid min-w-0 gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)]">
      <h3 className="font-bold">Spielstand-Archiv</h3>
      <p className="text-sm text-fg-dim">
        Der gewählte Stand ist die Grundlage der automatischen Häkchen.
        Verwaltung und Details der Stände findest du auf der Seite{" "}
        <Link className="underline" to="/spielstand">
          Spielstand
        </Link>
        .
      </p>
      {archive.data ? (
        archive.data.length ? (
          <Field label="Gewählter Stand" htmlFor={selectId}>
            <Select
              value={activeId === undefined ? "" : String(activeId)}
              disabled={select.isPending}
              onValueChange={(value) => {
                const id = Number(value);
                if (id !== activeId && !select.isPending) select.mutate(id);
              }}
            >
              <SelectTrigger id={selectId}>
                <SelectValue placeholder="Stand wählen …" />
              </SelectTrigger>
              <SelectContent>
                {archive.data.map((save) => (
                  <SelectItem key={save.id} value={String(save.id)}>
                    {archiveEntryLabel(save, save.id === activeId)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <p>Noch kein Spielstand im Archiv.</p>
        )
      ) : archive.isPending ? (
        <LoadingState label="Archiv wird geladen …" />
      ) : (
        <ErrorState
          message={messageFor(archive.error)}
          onRetry={() => void archive.refetch()}
        />
      )}
      {select.isError && (
        <p className="text-danger" role="alert">
          {messageFor(select.error)}
        </p>
      )}
    </div>
  );
}
