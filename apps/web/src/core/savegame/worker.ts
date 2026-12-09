import { type SaveUpload, saveUploadSchema } from "@ibso/shared/savegame";
import { readSaveSnapshot, SaveReadError } from "./extract-snapshot";
import { SaveStatsCollector } from "./extract-stats";
import { sha256 } from "./hash";

export type SaveWorkerResult =
  | { type: "progress"; percent: number }
  | { type: "summary"; upload: SaveUpload }
  | { type: "error"; message: string };

function send(message: SaveWorkerResult) {
  self.postMessage(message);
}

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    if (!/\.sav$/i.test(file.name)) {
      throw new SaveReadError(
        "Bitte wähle eine Satisfactory-Spielstanddatei (.sav).",
      );
    }
    send({ type: "progress", percent: 5 });
    const bytes = await file.arrayBuffer();
    const fileHash = await sha256(bytes);
    const statistics = new SaveStatsCollector();
    const snapshot = readSaveSnapshot(
      bytes,
      (percent) => send({ type: "progress", percent }),
      (object) => statistics.observe(object),
    );
    const stats = await statistics.result();
    const upload = saveUploadSchema.safeParse({
      fileHash,
      fileName: file.name,
      snapshot,
      stats,
    });
    if (!upload.success)
      throw new SaveReadError(
        "Der Spielstand-Auszug konnte nicht erstellt werden.",
      );
    send({ type: "summary", upload: upload.data });
  } catch (error) {
    send({
      type: "error",
      message:
        error instanceof SaveReadError
          ? error.message
          : "Die Spielstanddatei konnte nicht gelesen werden.",
    });
  }
};
