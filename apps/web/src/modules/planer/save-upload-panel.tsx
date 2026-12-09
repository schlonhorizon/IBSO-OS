import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { SaveUploadPanel } from "../../core/savegame/save-upload";
import { Button } from "../../ui";
import {
  type LastUpload,
  messageFor,
  progressKey,
  reconcileSave,
  uploadSave,
} from "./api";

export function PlannerSaveUpload({ lastUpload }: { lastUpload?: LastUpload }) {
  const client = useQueryClient();
  const reconcile = useMutation({
    mutationFn: reconcileSave,
    onSuccess: (progress) => {
      client.setQueryData(progressKey, progress);
      return client.invalidateQueries({ queryKey: progressKey });
    },
  });
  return (
    <SaveUploadPanel
      upload={async (summary) => {
        const result = await uploadSave(summary);
        if (result === "saved")
          void client.invalidateQueries({ queryKey: progressKey });
        return result;
      }}
    >
      {lastUpload && (
        <div className="grid min-w-0 justify-items-start gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)]">
          <h3 className="font-bold">Übernommener Spielstand</h3>
          <dl className="grid gap-x-[var(--space-2)] text-sm sm:grid-cols-[auto_1fr] [&_dt]:text-fg-dim [&_dd]:wrap-anywhere">
            <dt>Hochgeladen von</dt>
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
            onClick={() => reconcile.mutate()}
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
