import type { AppType } from "@ibso/server";
import {
  capacityResultSchema,
  type RecipeMode,
  type Werk,
  type WerkDeliveryInput,
  type WerkInput,
  type WerkListQuery,
  type WerkPositionInput,
  type WerkPositionUpdate,
  type WerkPowerInput,
  werkDeliverySavedSchema,
  werkRecipeSchema,
  werkSchema,
} from "@ibso/shared";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { hc } from "hono/client";

const client = hc<AppType>("/");
const werke = client.api.werke;

export const werkeKeys = {
  all: ["werke"] as const,
  list: (query: WerkListQuery) => ["werke", "liste", query] as const,
  detail: (id: number) => ["werke", "werk", id] as const,
  recipe: (id: number) => ["werke", "rezept", id] as const,
  commissionings: ["werke", "inbetriebnahmen"] as const,
  capacity: (includePlanned: boolean) =>
    ["werke", "kapazitaet", includePlanned] as const,
};

async function readError(response: Pick<Response, "json" | "status">) {
  const data = (await response.json().catch(() => undefined)) as
    | { error?: { message?: string } }
    | undefined;
  return new Error(
    data?.error?.message ?? `Anfrage fehlgeschlagen (${response.status}).`,
  );
}

async function fetchList(query: WerkListQuery, signal?: AbortSignal) {
  const response = await werke.$get(
    {
      query: {
        ...(query.q ? { q: query.q } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.archived ? { archived: query.archived } : {}),
      },
    },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkSchema.array().parse(await response.json());
}

async function fetchWerk(id: number, signal?: AbortSignal) {
  const response = await werke[":id"].$get(
    { param: { id: String(id) } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkSchema.parse(await response.json());
}

export function useWerkeQuery(query: WerkListQuery) {
  return useQuery({
    queryKey: werkeKeys.list(query),
    queryFn: ({ signal }) => fetchList(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useCapacityQuery(
  includePlanned: boolean,
  options: { refetchInterval?: number; retry?: boolean } = {},
) {
  return useQuery({
    ...options,
    queryKey: werkeKeys.capacity(includePlanned),
    queryFn: async ({ signal }) => {
      const response = await werke.kapazitaet.$get(
        { query: { includePlanned: includePlanned ? "true" : "false" } },
        { init: { signal } },
      );
      if (!response.ok) throw await readError(response);
      return capacityResultSchema.parse(await response.json());
    },
    placeholderData: keepPreviousData,
  });
}

export interface RecentCommissioning {
  werkId: number;
  werkName: string;
  employeeName: string;
  at: string;
}

/** Inbetriebnahmen der letzten 48 Stunden (Quelle: Ereignisprotokoll). */
export function useCommissioningsQuery(
  options: { refetchInterval?: number; retry?: boolean } = {},
) {
  return useQuery({
    ...options,
    queryKey: werkeKeys.commissionings,
    queryFn: async ({ signal }) => {
      const response = await werke.inbetriebnahmen.$get(
        {},
        { init: { signal } },
      );
      if (!response.ok) throw await readError(response);
      return (await response.json()) satisfies RecentCommissioning[];
    },
  });
}

export function useWerkQuery(id: number) {
  return useQuery({
    queryKey: werkeKeys.detail(id),
    queryFn: ({ signal }) => fetchWerk(id, signal),
    enabled: Number.isInteger(id) && id > 0,
  });
}

async function uploadImage(id: number, file: File): Promise<Werk> {
  const form = new FormData();
  form.set("image", file);
  const response = await fetch(`/api/werke/${id}/image`, {
    method: "PUT",
    body: form,
  });
  if (!response.ok) throw await readError(response);
  return werkSchema.parse(await response.json());
}

export interface SaveWerkVariables {
  id?: number;
  input: WerkInput;
  image: File | null;
}

/** Legt an oder aktualisiert; ein gewähltes Bild folgt als zweiter Schritt. */
export function useSaveWerkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input, image }: SaveWerkVariables) => {
      const response =
        id === undefined
          ? await werke.$post({ json: input })
          : await werke[":id"].$put({
              param: { id: String(id) },
              json: input,
            });
      if (!response.ok) throw await readError(response);
      const saved = werkSchema.parse(await response.json());
      if (!image) return saved;
      try {
        return await uploadImage(saved.id, image);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        throw new SavedWithoutImageError(saved, message);
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: werkeKeys.all }),
  });
}

/** Das Werk ist gespeichert, nur das Bild wurde abgelehnt. */
export class SavedWithoutImageError extends Error {
  readonly werk: Werk;

  constructor(werk: Werk, reason: string) {
    super(reason || "Das Titelbild konnte nicht gespeichert werden.");
    this.werk = werk;
  }
}

export function useArchiveMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archive }: { id: number; archive: boolean }) => {
      const route = werke[":id"][archive ? "archive" : "restore"];
      const response = await route.$post({ param: { id: String(id) } });
      if (!response.ok) throw await readError(response);
      return werkSchema.parse(await response.json());
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: werkeKeys.all }),
  });
}

/** Auswahl für „Verantwortlich“, gelesen über die HTTP-API des Team-Moduls. */
export function useProfileOptionsQuery() {
  return useQuery({
    queryKey: ["werke", "profile"],
    queryFn: async ({ signal }) => {
      const response = await client.api.team.profiles.$get(undefined, {
        init: { signal },
      });
      if (!response.ok) throw await readError(response);
      return (await response.json()).map(({ id, name }) => ({ id, name }));
    },
    staleTime: 60_000,
  });
}

async function fetchRecipe(id: number, signal?: AbortSignal) {
  const response = await werke[":id"].rezept.$get(
    { param: { id: String(id) } },
    { init: { signal } },
  );
  if (!response.ok) throw await readError(response);
  return werkRecipeSchema.parse(await response.json());
}

export function useRecipeQuery(id: number) {
  return useQuery({
    queryKey: werkeKeys.recipe(id),
    queryFn: ({ signal }) => fetchRecipe(id, signal),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** Rezept und Verteilung ändern sich mit jeder Lieferung: alles neu laden. */
function useRecipeInvalidation() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: werkeKeys.all });
}

export function useSavePositionMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  const param = { id: String(werkId) };
  return useMutation({
    mutationFn: async (variables: {
      positionId?: number;
      input: WerkPositionInput | WerkPositionUpdate;
    }) => {
      const response =
        variables.positionId === undefined
          ? await werke[":id"].positionen.$post({
              param,
              json: variables.input as WerkPositionInput,
            })
          : await werke[":id"].positionen[":pid"].$put({
              param: { ...param, pid: String(variables.positionId) },
              json: variables.input as WerkPositionUpdate,
            });
      if (!response.ok) throw await readError(response);
      return werkRecipeSchema.parse(await response.json());
    },
    onSettled: invalidate,
  });
}

export function useDeletePositionMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  return useMutation({
    mutationFn: async (positionId: number) => {
      const response = await werke[":id"].positionen[":pid"].$delete({
        param: { id: String(werkId), pid: String(positionId) },
      });
      if (!response.ok) throw await readError(response);
    },
    onSettled: invalidate,
  });
}

export function useSavePowerMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  return useMutation({
    mutationFn: async (input: WerkPowerInput) => {
      const response = await werke[":id"].strom.$put({
        param: { id: String(werkId) },
        json: input,
      });
      if (!response.ok) throw await readError(response);
    },
    onSettled: invalidate,
  });
}

export function useSaveDeliveryMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  return useMutation({
    mutationFn: async (variables: {
      deliveryId?: number;
      input: WerkDeliveryInput;
    }) => {
      const param = { id: String(werkId) };
      const response =
        variables.deliveryId === undefined
          ? await werke[":id"].lieferungen.$post({
              param,
              json: variables.input,
            })
          : await werke[":id"].lieferungen[":lid"].$put({
              param: { ...param, lid: String(variables.deliveryId) },
              json: variables.input,
            });
      if (!response.ok) throw await readError(response);
      return werkDeliverySavedSchema.parse(await response.json());
    },
    onSettled: invalidate,
  });
}

export function useDeleteDeliveryMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  return useMutation({
    mutationFn: async (deliveryId: number) => {
      const response = await werke[":id"].lieferungen[":lid"].$delete({
        param: { id: String(werkId), lid: String(deliveryId) },
      });
      if (!response.ok) throw await readError(response);
    },
    onSettled: invalidate,
  });
}

/** Schaltet den Rezept-Modus um; zurück auf „Einfach“ löst die Verknüpfung. */
export function useSetModeMutation(werkId: number) {
  const invalidate = useRecipeInvalidation();
  return useMutation({
    mutationFn: async (mode: RecipeMode) => {
      const param = { id: String(werkId) };
      const response =
        mode === "simple"
          ? await werke[":id"].plan.$delete({ param })
          : await werke[":id"].modus.$put({ param, json: { mode } });
      if (!response.ok) throw await readError(response);
      return werkRecipeSchema.parse(await response.json());
    },
    onSettled: invalidate,
  });
}
