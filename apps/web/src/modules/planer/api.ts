import type { AppType } from "@ibso/server";
import type {
  PlanInput,
  Progress,
  ProgressChange,
  SaveImport,
} from "@ibso/shared/planer";
import { hc } from "hono/client";

const api = hc<AppType>("/").api.planer;

export const progressKey = ["planer", "progress"];
export const plansKey = ["planer", "plans"];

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

export async function uploadSave(input: SaveImport) {
  const response = await api.progress.import.$post({ json: input });
  if (response.status === 409) {
    const { lastUpload } = await response.json();
    return { status: "older" as const, lastUpload };
  }
  if (response.status !== 200) throw await readError(response);
  return { status: "imported" as const, progress: await response.json() };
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
