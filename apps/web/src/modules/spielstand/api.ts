import type { AppType } from "@ibso/server";
import type { SaveUpload } from "@ibso/shared/savegame";
import { hc } from "hono/client";
import { uploadResult } from "../../core/savegame/use-save-batch";

const spielstand = hc<AppType>("/").api.spielstand;
const archive = spielstand.saves;
export const playersKey = ["spielstand", "spieler"];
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

export async function fetchPlayers(signal: AbortSignal) {
  const response = await spielstand.players.$get(undefined, {
    init: { signal },
  });
  if (!response.ok) throw await readError(response);
  return (await response.json()).players;
}

export async function assignPlayer(playerId: number, slug: string) {
  const response = await spielstand.players[":id"].profile.$put({
    param: { id: String(playerId) },
    json: { slug },
  });
  if (!response.ok) throw await readError(response);
}

export async function unassignPlayer(playerId: number) {
  const response = await spielstand.players[":id"].profile.$delete({
    param: { id: String(playerId) },
  });
  if (!response.ok) throw await readError(response);
}
