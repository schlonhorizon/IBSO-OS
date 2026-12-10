import type { AppType } from "@ibso/server";
import {
  capacityResultSchema,
  type Werk,
  type WerkPlanInput,
  werkPlanSavedSchema,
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
export const werkContextKey = (id: number) =>
  ["planer", "werk-kontext", id] as const;
export const planKey = (id: number) => ["planer", "plan", id] as const;
export const werkOverviewKey = ["planer", "werke", "uebersicht"] as const;

/** Fehlerantwort der API mit HTTP-Status, damit Aufrufer darauf reagieren können. */
export class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function readError(response: {
  status: number;
  json(): Promise<unknown>;
}) {
  const data = (await response.json().catch(() => undefined)) as
    | { error?: { message?: string } }
    | undefined;
  return new RequestError(
    data?.error?.message ?? "Die Anfrage ist fehlgeschlagen.",
    response.status,
  );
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

/** Ändert einen gespeicherten Plan, `PUT /api/planer/plans/:id`. */
export async function updatePlan(
  id: number,
  name: string,
  input: PlanInput,
  expectedProgress?: Progress,
) {
  const response = await api.plans[":id"].$put({
    param: { id: String(id) },
    json: {
      name,
      input,
      expectedProgress: expectedProgress && {
        recipeIds: [...expectedProgress.recipeIds],
        buildingIds: [...expectedProgress.buildingIds],
      },
    },
  });
  if (response.status !== 200) throw await readError(response);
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
export async function fetchWerkRecipe(id: number, signal?: AbortSignal) {
  const response = await werke[":id"].rezept.$get(
    { param: { id: String(id) } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkRecipeSchema.parse(await response.json());
}

/** Ein einzelnes Werk, auch archiviert, `GET /api/werke/:id`. */
export async function fetchWerk(id: number, signal?: AbortSignal) {
  const response = await werke[":id"].$get(
    { param: { id: String(id) } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkSchema.parse(await response.json());
}

/** Legt ein Werk mit dem Namen an, `POST /api/werke`. */
export async function createWerk(name: string) {
  const response = await werke.$post({ json: { name } });
  if (!response.ok) throw await readError(response);
  return werkSchema.parse(await response.json());
}

/** Überträgt die Planung ans Werk, `PUT /api/werke/:id/plan`. */
export async function putWerkPlan(werkId: number, plan: WerkPlanInput) {
  const response = await werke[":id"].plan.$put({
    param: { id: String(werkId) },
    json: plan,
  });
  if (!response.ok) throw await readError(response);
  return werkPlanSavedSchema.parse(await response.json());
}

/** Löst die Verknüpfung, `DELETE /api/werke/:id/plan`. */
export async function unlinkWerkPlan(werkId: number) {
  const response = await werke[":id"].plan.$delete({
    param: { id: String(werkId) },
  });
  if (!response.ok) throw await readError(response);
}

/** Werk mit dem, was an seinem Rezept hängt. */
export interface WerkOverview {
  werk: Werk;
  planId: number | null;
  planTitle: string | null;
  /** Ein Plan oder Positionen eines einfachen Rezepts, die ein Anhängen ersetzt. */
  hasRecipe: boolean;
}

/** Alle Werke, auch archivierte, mit Planung und Rezeptstand. */
export async function fetchWerkOverview(
  signal?: AbortSignal,
): Promise<WerkOverview[]> {
  const list = await werke.$get(
    { query: { archived: "include" } },
    { init: { signal } },
  );
  if (!list.ok) throw await readError(list);
  const all = werkSchema.array().parse(await list.json());
  return Promise.all(
    all.map(async (werk) => {
      const recipe = await fetchWerkRecipe(werk.id, signal);
      return {
        werk,
        planId: recipe.plan?.id ?? null,
        planTitle: recipe.plan?.title ?? null,
        hasRecipe:
          recipe.plan !== null ||
          recipe.inputs.length + recipe.outputs.length > 0,
      };
    }),
  );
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
