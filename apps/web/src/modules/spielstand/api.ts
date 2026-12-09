import type { AppType } from "@ibso/server";
import type { SaveUpload } from "@ibso/shared/savegame";
import { hc } from "hono/client";
import { uploadResult } from "../../core/savegame/use-save-batch";

const archive = hc<AppType>("/").api.spielstand.saves;
export const archiveKey = ["spielstand", "archiv"];

async function readError(response: Pick<Response, "json">) {
  const data = await response.json().catch(() => undefined);
  return new Error(data?.error?.message ?? "Die Anfrage ist fehlgeschlagen.");
}

export async function uploadSave(summary: SaveUpload) {
  return uploadResult(await archive.$post({ json: summary }));
}

export async function fetchArchive(signal: AbortSignal) {
  const response = await archive.$get(undefined, { init: { signal } });
  if (!response.ok) throw await readError(response);
  return (await response.json()).saves;
}

export async function fetchSave(id: string, signal: AbortSignal) {
  const response = await archive[":id"].$get(
    { param: { id } },
    { init: { signal } },
  );
  if (response.status !== 200) throw await readError(response);
  return (await response.json()).save;
}

export async function removeSave(id: string) {
  const response = await archive[":id"].$delete({ param: { id } });
  if (!response.ok) throw await readError(response);
}

export type ArchivedSave = Awaited<ReturnType<typeof fetchSave>>;
