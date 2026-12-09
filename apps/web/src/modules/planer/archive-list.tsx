import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Square } from "lucide-react";
import { Link } from "react-router";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { Button, ErrorState, LoadingState } from "../../ui";
import {
  applyArchivedSave,
  archiveKey,
  fetchArchive,
  messageFor,
  progressKey,
} from "./api";

export function ArchiveList({ activeId }: { activeId?: number }) {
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
          <ul className="grid min-w-0 gap-[var(--space-1)]">
            {archive.data.map((save) => {
              const active = save.id === activeId;
              const Icon = active ? Check : Square;
              return (
                <li key={save.id} className="min-w-0">
                  <Button
                    variant={active ? "primary" : "ghost"}
                    className="h-auto w-full justify-start text-left normal-case"
                    aria-pressed={active}
                    aria-disabled={select.isPending}
                    onClick={() => {
                      if (!active && !select.isPending) select.mutate(save.id);
                    }}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block font-bold">
                        {save.sessionName}
                        {active && " (aktiv)"}
                      </span>
                      <span className="block text-xs font-medium">
                        Gespeichert{" "}
                        <time dateTime={save.savedAt}>
                          {saveDateTime.format(new Date(save.savedAt))}
                        </time>{" "}
                        · Spielzeit {formatPlayTime(save.playDurationSeconds)}
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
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
