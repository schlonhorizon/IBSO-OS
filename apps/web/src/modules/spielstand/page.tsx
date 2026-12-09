import type { SessionProfile } from "@ibso/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { SaveUploadPanel } from "../../core/savegame/save-upload";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ErrorState,
  LoadingState,
  Panel,
  PanelTitle,
} from "../../ui";
import {
  archiveKey,
  fetchArchive,
  fetchSave,
  removeSave,
  uploadSave,
} from "./api";
import { SaveDetails } from "./save-details";

function ArchiveDetail({ id }: { id: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const session = client.getQueryData<SessionProfile>(sessionQueryKey);
  const detail = useQuery({
    queryKey: [...archiveKey, id],
    queryFn: ({ signal }) => fetchSave(id, signal),
  });
  const remove = useMutation({
    mutationFn: removeSave,
    onSuccess: async () => {
      navigate("/spielstand");
      client.removeQueries({ queryKey: [...archiveKey, id], exact: true });
      await client.invalidateQueries({ queryKey: archiveKey, exact: true });
    },
  });
  if (detail.isPending)
    return <LoadingState label="Spielstand wird geladen …" />;
  if (detail.isError)
    return (
      <ErrorState
        message={detail.error.message}
        onRetry={() => void detail.refetch()}
      />
    );

  return (
    <section className="grid min-w-0 gap-[var(--space-2)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-1)]">
        <h2 className="wrap-anywhere text-xl font-bold">
          {detail.data.fileName}
        </h2>
        {session?.isAdmin && (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="danger">Spielstand löschen</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Spielstand löschen</DialogTitle>
                <DialogDescription>
                  „{detail.data.fileName}“ wird aus dem Archiv gelöscht.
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
                  onClick={() => remove.mutate(id)}
                >
                  Löschen
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
      <SaveDetails save={detail.data} />
    </section>
  );
}

export function SavePage() {
  const { id } = useParams();
  const client = useQueryClient();
  const archive = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
  });

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <h1 className="text-3xl font-black font-wider uppercase text-fg sm:text-5xl">
        Spielstand
      </h1>
      <SaveUploadPanel
        upload={async (summary) => {
          const result = await uploadSave(summary);
          if (result === "saved")
            void client.invalidateQueries({
              queryKey: archiveKey,
              exact: true,
            });
          return result;
        }}
      />
      <Panel className="grid min-w-0 gap-[var(--space-2)] p-[var(--space-2)]">
        <PanelTitle>Archiv</PanelTitle>
        {archive.isPending && <LoadingState label="Archiv wird geladen …" />}
        {archive.isError && (
          <ErrorState
            message={archive.error.message}
            onRetry={() => void archive.refetch()}
          />
        )}
        {archive.data?.length === 0 && <p>Das Archiv ist leer.</p>}
        {archive.data && archive.data.length > 0 && (
          <ul className="grid gap-[var(--space-1)]">
            {archive.data.map((save) => (
              <li
                key={save.id}
                className="grid gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)]"
              >
                <Link
                  to={`/spielstand/${save.id}`}
                  aria-current={id === String(save.id) ? "page" : undefined}
                  className="wrap-anywhere font-bold underline"
                >
                  {save.fileName}
                </Link>
                <p className="wrap-anywhere text-sm text-fg-dim">
                  <time dateTime={save.savedAt}>
                    {saveDateTime.format(new Date(save.savedAt))}
                  </time>
                  {" · "}
                  {save.sessionName}
                  {" · "}
                  {formatPlayTime(save.playDurationSeconds)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {id && <ArchiveDetail key={id} id={id} />}
    </div>
  );
}
