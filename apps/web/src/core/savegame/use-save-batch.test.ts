import type { SaveUpload } from "@ibso/shared/savegame";
import { expect, it, vi } from "vitest";
import { SaveStatsCollector } from "./extract-stats";
import { processSaveBatch, uploadResult } from "./use-save-batch";

it("verarbeitet Dateien nacheinander und unterscheidet Fehler und Duplikate", async () => {
  const files = ["Neu.sav", "Kaputt.sav", "SchonDa.sav"].map(
    (name) => new File(["Test"], name),
  );
  const stats = await new SaveStatsCollector().result();
  const summary: SaveUpload = {
    fileName: "",
    fileHash: "a".repeat(64),
    snapshot: {
      sessionName: "Test",
      saveDateTime: "2026-12-07T00:13:24.542Z",
      playDurationSeconds: 100,
      phase: null,
      highestPurchasedTier: 0,
      highestAvailableTier: 0,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    },
    stats,
  };
  const upload = vi.fn(async (value: SaveUpload) =>
    uploadResult(
      value.fileName === "Neu.sav"
        ? new Response(null, { status: 201 })
        : Response.json({ error: { code: "duplicate_save" } }, { status: 409 }),
    ),
  );
  const update = vi.fn();
  const parse = vi.fn(
    async (
      file: File,
      _signal: AbortSignal,
      progress: (value: number) => void,
    ) => {
      if (file.name === "Kaputt.sav")
        throw new Error("Die Spielstanddatei ist beschädigt.");
      progress(50);
      return { ...summary, fileName: file.name };
    },
  );
  await processSaveBatch(
    files,
    upload,
    new AbortController().signal,
    update,
    parse,
  );
  expect(parse.mock.calls.map(([file]) => file.name)).toEqual(
    files.map((file) => file.name),
  );
  expect(upload.mock.calls.map(([value]) => value.fileName)).toEqual([
    "Neu.sav",
    "SchonDa.sav",
  ]);
  expect(upload.mock.invocationCallOrder[0]).toBeLessThan(
    parse.mock.invocationCallOrder[1],
  );
  expect(update.mock.calls).toContainEqual([
    0,
    { status: "reading", percent: 50 },
  ]);
  expect(update.mock.calls).toContainEqual([
    0,
    { status: "saved" },
    summary.snapshot.saveDateTime,
  ]);
  expect(update.mock.calls).toContainEqual([
    1,
    { status: "error", message: "Die Spielstanddatei ist beschädigt." },
    undefined,
  ]);
  expect(update.mock.calls).toContainEqual([
    2,
    { status: "skipped" },
    summary.snapshot.saveDateTime,
  ]);
});
