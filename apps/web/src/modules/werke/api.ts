import type { AppType } from "@ibso/server";
import {
  type Werk,
  type WerkInput,
  type WerkListQuery,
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
