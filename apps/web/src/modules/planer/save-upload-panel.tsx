import type { SaveImport } from "@ibso/shared/planer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import type { SaveWorkerResult } from "../../core/savegame/worker";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  MeterBar,
  Panel,
  PanelTitle,
  Toggle,
} from "../../ui";
import { type LastUpload, messageFor, progressKey, uploadSave } from "./api";

const dateTime = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "medium",
});

function formatPlayTime(seconds: number) {
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min ${seconds % 60} s`;
}

export function SaveUploadPanel({ lastUpload }: { lastUpload?: LastUpload }) {
  const chooseRef = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const workerRef = useRef<Worker | null>(null);
  const [percent, setPercent] = useState<number>();
  const [reconcile, setReconcile] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [older, setOlder] = useState<{
    input: SaveImport;
    lastUpload: LastUpload;
  }>();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: uploadSave,
    onSuccess: async (result, input) => {
      if (result.status === "older") {
        setOlder({ input, lastUpload: result.lastUpload });
        return;
      }
      client.setQueryData(progressKey, result.progress);
      setNotice("Spielstand übernommen.");
      await client.invalidateQueries({ queryKey: progressKey });
    },
    onError: (error) => setError(messageFor(error)),
  });
  const busy = percent !== undefined || mutation.isPending;

  useEffect(() => () => workerRef.current?.terminate(), []);

  function start(file: File) {
    if (busy || workerRef.current) return;
    setError("");
    setNotice("");
    setOlder(undefined);
    try {
      const worker = new Worker(
        new URL("../../core/savegame/worker.ts", import.meta.url),
        {
          type: "module",
        },
      );
      workerRef.current = worker;
      setPercent(0);
      const finish = () => {
        worker.terminate();
        workerRef.current = null;
        setPercent(undefined);
      };
      worker.onmessage = ({ data }: MessageEvent<SaveWorkerResult>) => {
        if (data.type === "progress") {
          setPercent(data.percent);
          return;
        }
        finish();
        if (data.type === "error") setError(data.message);
        else mutation.mutate({ snapshot: data.snapshot, reconcile });
      };
      worker.onerror = () => {
        finish();
        setError("Der Spielstand konnte im Browser nicht gelesen werden.");
      };
      worker.postMessage(file);
    } catch {
      workerRef.current?.terminate();
      workerRef.current = null;
      setPercent(undefined);
      setError("Der Spielstand konnte im Browser nicht gelesen werden.");
    }
  }

  return (
    <Panel
      className="grid min-w-0 gap-[var(--space-2)] p-[var(--space-2)]"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = busy ? "none" : "copy";
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) start(file);
      }}
    >
      <PanelTitle>Spielstand übernehmen</PanelTitle>
      <p className="text-sm text-fg-dim">
        Ziehe eine .sav-Datei hierher oder wähle sie aus. Die Datei bleibt im
        Browser.
      </p>
      <div className="flex flex-wrap items-start gap-[var(--space-1)]">
        <Input
          id={inputId}
          type="file"
          hidden
          accept=".sav"
          aria-label="Spielstanddatei"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) start(file);
          }}
        />
        <Button asChild>
          <button
            ref={chooseRef}
            type="button"
            aria-disabled={busy}
            onClick={() => {
              const input = document.getElementById(inputId);
              if (!busy && input instanceof HTMLInputElement) input.click();
            }}
          >
            Datei wählen
          </button>
        </Button>
        <Toggle
          label="Mit Spielstand abgleichen"
          pressed={reconcile}
          onPressedChange={setReconcile}
          disabled={busy}
          className="[&_span]:whitespace-normal"
        />
      </div>
      {reconcile && (
        <p className="text-sm text-fg-dim">
          Beim Übernehmen werden zusätzliche manuelle Häkchen entfernt.
        </p>
      )}
      {percent !== undefined && (
        <div className="grid gap-[var(--space-1)]">
          <p role="status">Spielstand wird gelesen …</p>
          <MeterBar value={percent} max={100} ariaLabel="Spielstand lesen" />
        </div>
      )}
      {mutation.isPending && percent === undefined && (
        <p role="status">Fortschritt wird übernommen …</p>
      )}
      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {lastUpload && (
        <div className="min-w-0 border-t border-line-soft pt-[var(--space-1)]">
          <h3 className="font-bold">Letzter Upload</h3>
          <dl className="grid gap-x-[var(--space-2)] text-sm sm:grid-cols-[auto_1fr] [&_dt]:text-fg-dim [&_dd]:wrap-anywhere">
            <dt>Hochgeladen von</dt>
            <dd>{lastUpload.uploaderName}</dd>
            <dt>Übernommen am</dt>
            <dd>
              <time dateTime={lastUpload.uploadedAt}>
                {dateTime.format(new Date(lastUpload.uploadedAt))}
              </time>
            </dd>
            <dt>Spielstand vom</dt>
            <dd>
              <time dateTime={lastUpload.snapshot.saveDateTime}>
                {dateTime.format(new Date(lastUpload.snapshot.saveDateTime))}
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
          </dl>
        </div>
      )}
      <Dialog
        open={older !== undefined}
        onOpenChange={(open) => {
          if (!open) setOlder(undefined);
        }}
      >
        {older && (
          <DialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              chooseRef.current?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>Älterer Spielstand</DialogTitle>
              <DialogDescription>
                Dieser Spielstand vom{" "}
                {dateTime.format(new Date(older.input.snapshot.saveDateTime))}{" "}
                ist älter als der zuletzt übernommene Spielstand vom{" "}
                {dateTime.format(
                  new Date(older.lastUpload.snapshot.saveDateTime),
                )}
                .
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost">Abbrechen</Button>
              </DialogClose>
              <Button
                onClick={() => {
                  setOlder(undefined);
                  mutation.mutate({
                    ...older.input,
                    confirmedUploadId: older.lastUpload.id,
                  });
                }}
              >
                Trotzdem übernehmen
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Panel>
  );
}
