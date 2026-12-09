import type { SaveSnapshot } from "@ibso/shared/savegame";
import { readSaveSnapshot, SaveReadError } from "./extract-snapshot";

export type SaveWorkerResult =
  | { type: "progress"; percent: number }
  | { type: "snapshot"; snapshot: SaveSnapshot }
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
    const snapshot = readSaveSnapshot(bytes, (percent) =>
      send({ type: "progress", percent }),
    );
    send({ type: "snapshot", snapshot });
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
