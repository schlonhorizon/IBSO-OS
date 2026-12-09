import type { SessionProfile } from "@ibso/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Panel,
  PanelTitle,
} from "../../ui";
import { archiveKey, removeSave } from "./api";
import { SaveDetails } from "./save-details";
import type { ArchiveSummary } from "./save-status";
import { WithSave } from "./with-save";

function DeleteSave({
  save,
  selected,
}: {
  save: ArchiveSummary;
  selected: boolean;
}) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const remove = useMutation({
    mutationFn: removeSave,
    onSuccess: async () => {
      client.removeQueries({ queryKey: [...archiveKey, String(save.id)] });
      if (selected) navigate("/spielstand?tab=archiv");
      await client.invalidateQueries({ queryKey: archiveKey, exact: true });
    },
  });
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger" aria-label={`${save.fileName} löschen`}>
          Löschen
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Spielstand löschen</DialogTitle>
          <DialogDescription>
            „{save.fileName}“ wird aus dem Archiv gelöscht.
          </DialogDescription>
        </DialogHeader>
        {remove.isError && (
          <p role="alert" className="text-danger">
            {remove.error.message}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button>Abbrechen</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate(String(save.id))}
          >
            Löschen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ArchiveTab({
  saves,
  selectedId,
}: {
  saves: ReadonlyArray<ArchiveSummary>;
  selectedId: string;
}) {
  const client = useQueryClient();
  const session = client.getQueryData<SessionProfile>(sessionQueryKey);

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <Panel className="grid min-w-0 gap-[var(--space-2)] p-[var(--space-2)]">
        <PanelTitle>Archiv</PanelTitle>
        <p className="text-sm text-fg-dim">
          {saves.length} {saves.length === 1 ? "Spielstand" : "Spielstände"},
          neuester zuerst. Ein Klick auf den Namen zeigt ihn in allen Tabs.
        </p>
        <ul className="grid gap-[var(--space-1)]">
          {saves.map((save) => {
            const current = String(save.id) === selectedId;
            return (
              <li
                key={save.id}
                className="grid min-w-0 gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="grid min-w-0 gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-[var(--space-1)]">
                    <Link
                      to={{
                        pathname: `/spielstand/${save.id}`,
                        search: "?tab=archiv",
                      }}
                      aria-current={current ? "page" : undefined}
                      className="wrap-anywhere font-bold underline"
                    >
                      {save.fileName}
                    </Link>
                    {current && <Badge variant="accent">Angezeigt</Badge>}
                  </div>
                  <p className="wrap-anywhere text-sm text-fg-dim">
                    <time dateTime={save.savedAt}>
                      {saveDateTime.format(new Date(save.savedAt))}
                    </time>
                    {" · "}
                    {save.sessionName}
                    {" · "}
                    {formatPlayTime(save.playDurationSeconds)}
                  </p>
                </div>
                {session?.isAdmin && (
                  <DeleteSave save={save} selected={current} />
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Collapsible className="grid min-w-0 gap-[var(--space-2)]">
        <CollapsibleTrigger variant="bar">
          Detailtabellen des angezeigten Spielstands
        </CollapsibleTrigger>
        <CollapsibleContent className="grid min-w-0 gap-[var(--space-2)]">
          <WithSave id={selectedId}>
            {(save) => <SaveDetails save={save} />}
          </WithSave>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
