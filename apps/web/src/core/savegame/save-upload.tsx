import { type ReactNode, useId } from "react";
import { Button, Input, MeterBar, Panel, PanelTitle } from "../../ui";
import { saveDateTime } from "./format";
import { type BatchRow, type UploadSave, useSaveBatch } from "./use-save-batch";

function Status({ row }: { row: BatchRow }) {
  switch (row.status) {
    case "queued":
      return <span>Wartet</span>;
    case "reading":
      return (
        <MeterBar
          value={row.percent}
          max={100}
          ariaLabel={`${row.fileName} lesen`}
        />
      );
    case "uploading":
      return <span>Wird archiviert …</span>;
    case "saved":
      return <span>Archiviert</span>;
    case "skipped":
      return <span>Bereits im Archiv</span>;
    case "error":
      return (
        <span className="text-danger" role="alert">
          {row.message}
        </span>
      );
  }
}

export function SaveUploadPanel({
  upload,
  children,
}: {
  upload: UploadSave;
  children?: ReactNode;
}) {
  const { busy, rows, start } = useSaveBatch(upload);
  const inputId = useId();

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
        start(Array.from(event.dataTransfer.files));
      }}
    >
      <PanelTitle>Spielstände hochladen</PanelTitle>
      <p className="text-sm text-fg-dim">
        Ziehe .sav-Dateien hierher oder wähle sie aus. Die Dateien werden im
        Browser ausgewertet.
      </p>
      <div>
        <Input
          id={inputId}
          type="file"
          hidden
          multiple
          accept=".sav"
          aria-label="Spielstanddateien"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            start(files);
          }}
        />
        <Button
          type="button"
          aria-disabled={busy}
          onClick={() => {
            const input = document.getElementById(inputId);
            if (!busy && input instanceof HTMLInputElement) input.click();
          }}
        >
          Dateien wählen
        </Button>
      </div>
      {rows.length > 0 && (
        <ul aria-live="polite" className="grid gap-[var(--space-1)]">
          {rows.map((row) => (
            <li
              key={row.index}
              className="grid min-w-0 gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-1)] text-sm"
            >
              <strong className="wrap-anywhere">{row.fileName}</strong>
              {row.savedAt && (
                <time dateTime={row.savedAt}>
                  {saveDateTime.format(new Date(row.savedAt))}
                </time>
              )}
              <Status row={row} />
            </li>
          ))}
        </ul>
      )}
      {children}
    </Panel>
  );
}
