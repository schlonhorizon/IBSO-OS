import type { SaveUpload } from "@ibso/shared/savegame";
import { useEffect, useRef, useState } from "react";
import type { SaveWorkerResult } from "./worker";

const readError = "Der Spielstand konnte im Browser nicht gelesen werden.";
export type UploadSave = (upload: SaveUpload) => Promise<"saved" | "skipped">;
type BatchStatus =
  | { status: "queued" }
  | { status: "reading"; percent: number }
  | { status: "uploading" | "saved" | "skipped" }
  | { status: "error"; message: string };

export type BatchRow = {
  index: number;
  fileName: string;
  savedAt?: string;
} & BatchStatus;

export async function uploadResult(
  response: Pick<Response, "status" | "json">,
) {
  if (response.status === 201) return "saved";
  const body = await response.json().catch(() => undefined);
  if (response.status === 409 && body?.error?.code === "duplicate_save")
    return "skipped";
  throw new Error(
    body?.error?.message ?? "Die Archivierung ist fehlgeschlagen.",
  );
}

function readFile(
  file: File,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  return new Promise<SaveUpload>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    function stop() {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
    }
    function cancel() {
      stop();
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }: MessageEvent<SaveWorkerResult>) => {
      if (data.type === "progress") {
        progress(data.percent);
        return;
      }
      stop();
      if (data.type === "error") reject(new Error(data.message));
      else resolve(data.upload);
    };
    worker.onerror = () => {
      stop();
      reject(new Error(readError));
    };
    try {
      worker.postMessage(file);
    } catch {
      stop();
      reject(new Error(readError));
    }
  });
}

export async function processSaveBatch(
  files: File[],
  upload: UploadSave,
  signal: AbortSignal,
  onChange: (index: number, status: BatchStatus, savedAt?: string) => void,
  parse = readFile,
) {
  for (const [index, file] of files.entries()) {
    if (signal.aborted) return;
    let savedAt: string | undefined;
    try {
      onChange(index, { status: "reading", percent: 0 });
      const summary = await parse(file, signal, (percent) =>
        onChange(index, { status: "reading", percent }),
      );
      if (signal.aborted) return;
      savedAt = summary.snapshot.saveDateTime;
      onChange(index, { status: "uploading" }, savedAt);
      const status = await upload(summary);
      if (!signal.aborted) onChange(index, { status }, savedAt);
    } catch (error) {
      if (signal.aborted) return;
      const message =
        error instanceof Error && error.name === "Error"
          ? error.message
          : "Der Spielstand konnte nicht verarbeitet werden.";
      onChange(index, { status: "error", message }, savedAt);
    }
  }
}

export function useSaveBatch(upload: UploadSave) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<BatchRow[]>([]);
  useEffect(() => () => active.current?.abort(), []);

  function start(files: File[]) {
    if (active.current || files.length === 0) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setRows(
      files.map((file, index) => ({
        index,
        fileName: file.name,
        status: "queued",
      })),
    );
    void processSaveBatch(
      files,
      upload,
      controller.signal,
      (index, status, savedAt) => {
        setRows((current) =>
          current
            .map((row) =>
              row.index === index
                ? { index, fileName: row.fileName, savedAt, ...status }
                : row,
            )
            .sort(
              (a, b) =>
                (b.savedAt ?? "").localeCompare(a.savedAt ?? "") ||
                a.index - b.index,
            ),
        );
      },
    ).finally(() => {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    });
  }

  return { busy, rows, start };
}
