import type { AppType } from "@ibso/server";
import {
  capacityResultSchema,
  werkRecipeSchema,
  werkSchema,
} from "@ibso/shared";
import type { PlanInput, Progress, ProgressChange } from "@ibso/shared/planer";
import type { SaveUpload } from "@ibso/shared/savegame";
import { hc } from "hono/client";

import { uploadResult } from "../../core/savegame/use-save-batch";

const { planer: api, spielstand, werke } = hc<AppType>("/").api;

export const progressKey = ["planer", "progress"];
export const archiveKey = ["planer", "archiv"];
export const plansKey = ["planer", "plans"];
export const werkeKey = ["planer", "werke"];
export const capacityKey = ["planer", "werke", "kapazitaet"];
export const werkRecipeKey = (id: number) => ["planer", "werke", id] as const;

async function readError(response: { json(): Promise<unknown> }) {
  const data = (await response.json().catch(() => undefined)) as
    | { error?: { message?: string } }
    | undefined;
  return new Error(data?.error?.message ?? "Die Anfrage ist fehlgeschlagen.");
}

export function messageFor(error: unknown) {
  return error instanceof Error &&
    error.name !== "TypeError" &&
    error.name !== "SyntaxError"
    ? error.message
    : "Der Fabrikplaner ist gerade nicht erreichbar.";
}

export async function fetchProgress(signal: AbortSignal) {
  const response = await api.progress.$get(undefined, { init: { signal } });
  if (!response.ok) throw await readError(response);
  return response.json();
}

export type GroupProgress = Awaited<ReturnType<typeof fetchProgress>>;
export type LastUpload = NonNullable<GroupProgress["lastUpload"]>;

export async function uploadSave(input: SaveUpload) {
  return uploadResult(await spielstand.saves.$post({ json: input }));
}

export async function fetchArchive(signal: AbortSignal) {
  const response = await spielstand.saves.$get(undefined, {
    init: { signal },
  });
  if (!response.ok) throw await readError(response);
  return (await response.json()).saves;
}

export type ArchiveEntry = Awaited<ReturnType<typeof fetchArchive>>[number];

/** Lädt den Archivstand frisch und macht ihn zur Grundlage der Häkchen. */
export async function applyArchivedSave(id: number) {
  const archived = await spielstand.saves[":id"].$get({
    param: { id: String(id) },
  });
  if (archived.status !== 200) throw await readError(archived);
  const { save } = await archived.json();
  const response = await api.progress.save[":id"].$put({
    param: { id: String(id) },
    json: save.snapshot,
  });
  if (response.status !== 200) throw await readError(response);
  return response.json();
}

export async function updateProgress(change: ProgressChange) {
  const response = await api.progress.$put({ json: change });
  if (response.status !== 200) throw await readError(response);
  return response.json();
}

export async function fetchPlans(signal: AbortSignal) {
  const response = await api.plans.$get(undefined, { init: { signal } });
  if (!response.ok) throw await readError(response);
  return (await response.json()).plans;
}

export async function fetchPlan(id: number) {
  const response = await api.plans[":id"].$get({ param: { id: String(id) } });
  if (response.status !== 200) throw await readError(response);
  return (await response.json()).plan;
}

export async function savePlan(
  name: string,
  input: PlanInput,
  sourcePlanId?: number,
  expectedProgress?: Progress,
) {
  const response = await api.plans.$post({
    json: {
      name,
      input,
      sourcePlanId,
      expectedProgress: expectedProgress && {
        recipeIds: [...expectedProgress.recipeIds],
        buildingIds: [...expectedProgress.buildingIds],
      },
    },
  });
  if (response.status !== 201) throw await readError(response);
  return (await response.json()).plan;
}

export async function deletePlan(id: number) {
  const response = await api.plans[":id"].$delete({
    param: { id: String(id) },
  });
  if (!response.ok) throw await readError(response);
}

export type SavedPlan = Awaited<ReturnType<typeof fetchPlan>>;

/** Werke, die als Lieferant in Frage kommen: alle nicht archivierten. */
export async function fetchWerke(signal: AbortSignal) {
  const response = await werke.$get(
    { query: { archived: "hide" } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkSchema.array().parse(await response.json());
}

/** Rezept eines Werks mit Ausgängen und freier Kapazität je Produkt. */
export async function fetchWerkRecipe(id: number, signal: AbortSignal) {
  const response = await werke[":id"].rezept.$get(
    { param: { id: String(id) } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkRecipeSchema.parse(await response.json());
}

/** Kapazität je Produkt über alle Werke in Betrieb, `GET /api/werke/kapazitaet`. */
export async function fetchCapacity(signal: AbortSignal) {
  const response = await werke.kapazitaet.$get(
    { query: {} },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return capacityResultSchema.parse(await response.json());
}
