import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { SaveUploadPanel } from "../../core/savegame/save-upload";
import { Button } from "../../ui";
import {
  applyArchivedSave,
  archiveKey,
  type LastUpload,
  messageFor,
  progressKey,
  uploadSave,
} from "./api";
import { ArchiveList } from "./archive-list";

export function PlannerSaveUpload({ lastUpload }: { lastUpload?: LastUpload }) {
  const client = useQueryClient();
  const reconcile = useMutation({
    mutationFn: applyArchivedSave,
    onSuccess: (progress) => {
      client.setQueryData(progressKey, progress);
      return client.invalidateQueries({ queryKey: progressKey });
    },
  });
  return (
    <SaveUploadPanel
      upload={async (summary) => {
        const result = await uploadSave(summary);
        if (result === "saved" || result === "skipped") {
          void client.invalidateQueries({ queryKey: progressKey });
          void client.invalidateQueries({ queryKey: archiveKey });
        }
        return result;
      }}
    >
      <ArchiveList activeId={lastUpload?.id} />
      {lastUpload && (
        <div className="grid min-w-0 justify-items-start gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)]">
          <h3 className="font-bold">Übernommener Spielstand</h3>
          <dl className="grid gap-x-[var(--space-2)] text-sm sm:grid-cols-[auto_1fr] [&_dt]:text-fg-dim [&_dd]:wrap-anywhere">
            <dt>Übernommen von</dt>
            <dd>{lastUpload.uploaderName}</dd>
            <dt>Übernommen am</dt>
            <dd>
              <time dateTime={lastUpload.uploadedAt}>
                {saveDateTime.format(new Date(lastUpload.uploadedAt))}
              </time>
            </dd>
            <dt>Spielstand vom</dt>
            <dd>
              <time dateTime={lastUpload.snapshot.saveDateTime}>
                {saveDateTime.format(
                  new Date(lastUpload.snapshot.saveDateTime),
                )}
              </time>
            </dd>
            <dt>Spielzeit</dt>
            <dd>{formatPlayTime(lastUpload.snapshot.playDurationSeconds)}</dd>
            <dt>Sitzung</dt>
            <dd>{lastUpload.snapshot.sessionName}</dd>
            <dt>Höchste HUB-Stufe</dt>
            <dd>
              {lastUpload.snapshot.highestPurchasedTier} gekauft ·{" "}
              {lastUpload.snapshot.highestAvailableTier} verfügbar
            </dd>
            <dt>Freischaltungen im Spielstand</dt>
            <dd>
              {lastUpload.snapshot.hubMilestones.length} HUB-Meilensteine ·{" "}
              {lastUpload.snapshot.mamNodes.length} MAM-Knoten ·{" "}
              {lastUpload.snapshot.alternateRecipes.length} Alternativrezepte
            </dd>
          </dl>
          <Button
            type="button"
            variant="default"
            disabled={reconcile.isPending}
            onClick={() => reconcile.mutate(lastUpload.id)}
          >
            Mit Spielstand abgleichen
          </Button>
          {reconcile.isSuccess && <p role="status">Spielstand abgeglichen.</p>}
          {reconcile.isError && (
            <p className="text-danger" role="alert">
              {messageFor(reconcile.error)}
            </p>
          )}
        </div>
      )}
    </SaveUploadPanel>
  );
}
