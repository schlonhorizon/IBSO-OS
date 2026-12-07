import type { AppType } from "@ibso/server";
import {
  type AuthorsResponse,
  authorsResponseSchema,
  type CreateNormInput,
  type CreateSeriesInput,
  type Group,
  groupSchema,
  type NextNumber,
  type Norm,
  nextNumberSchema,
  normSchema,
  type Series,
  seriesSchema,
  type UpdateGroupInput,
  type UpdateNormInput,
  type UpdateSeriesInput,
} from "@ibso/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hc } from "hono/client";

const client = hc<AppType>("/");

export const normenKeys = {
  all: ["normen"] as const,
  authors: ["normen", "authors"] as const,
  groups: ["normen", "groups"] as const,
  series: ["normen", "series"] as const,
  norms: ["normen", "norms"] as const,
  norm: (id: number) => ["normen", "norm", id] as const,
  next: (params: { series?: number; partOf?: number }) =>
    ["normen", "next", params] as const,
};

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as {
      error?: { message?: string };
    };
    if (data?.error?.message) {
      return data.error.message;
    }
  } catch {
    // Fallback below
  }
  return `Anfrage fehlgeschlagen (${response.status}).`;
}

export async function fetchAuthors(): Promise<AuthorsResponse> {
  const response = await client.api.normen.authors.$get();
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return authorsResponseSchema.parse(await response.json());
}

export async function fetchGroups(): Promise<Group[]> {
  const response = await client.api.normen.groups.$get();
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return groupSchema.array().parse(await response.json());
}

export async function fetchSeries(): Promise<Series[]> {
  const response = await client.api.normen.series.$get();
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return seriesSchema.array().parse(await response.json());
}

export async function fetchNorms(): Promise<Norm[]> {
  const response = await client.api.normen.norms.$get();
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return normSchema.array().parse(await response.json());
}

export async function fetchNorm(id: number): Promise<Norm> {
  const response = await client.api.normen.norms[":id"].$get({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return normSchema.parse(await response.json());
}

export async function fetchNextNumber(params: {
  series?: number;
  partOf?: number;
}): Promise<NextNumber> {
  const query: Record<string, string> = {};
  if (params.partOf !== undefined) {
    query.part_of = String(params.partOf);
  } else if (params.series !== undefined) {
    query.series = String(params.series);
  }
  const response = await client.api.normen.next.$get({ query });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return nextNumberSchema.parse(await response.json());
}

export async function renameGroupRequest(
  code: number,
  input: UpdateGroupInput,
): Promise<Group> {
  const response = await client.api.normen.groups[":code"].$put({
    param: { code: String(code) },
    json: input,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return groupSchema.parse(await response.json());
}

export async function createSeriesRequest(
  input: CreateSeriesInput,
): Promise<Series> {
  const response = await client.api.normen.series.$post({ json: input });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return seriesSchema.parse(await response.json());
}

export async function updateSeriesRequest(
  code: number,
  input: UpdateSeriesInput,
): Promise<Series> {
  const response = await client.api.normen.series[":code"].$put({
    param: { code: String(code) },
    json: input,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return seriesSchema.parse(await response.json());
}

export async function deleteSeriesRequest(code: number): Promise<void> {
  const response = await client.api.normen.series[":code"].$delete({
    param: { code: String(code) },
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
}

export async function createNormRequest(input: CreateNormInput): Promise<Norm> {
  const response = await client.api.normen.norms.$post({ json: input });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return normSchema.parse(await response.json());
}

export async function updateNormRequest(
  id: number,
  input: UpdateNormInput,
): Promise<Norm> {
  const response = await client.api.normen.norms[":id"].$put({
    param: { id: String(id) },
    json: input,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  return normSchema.parse(await response.json());
}

export async function deleteNormRequest(id: number): Promise<void> {
  const response = await client.api.normen.norms[":id"].$delete({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
}

export function useAuthorsQuery() {
  return useQuery({
    queryKey: normenKeys.authors,
    queryFn: fetchAuthors,
  });
}

export function useGroupsQuery() {
  return useQuery({
    queryKey: normenKeys.groups,
    queryFn: fetchGroups,
  });
}

export function useSeriesQuery() {
  return useQuery({
    queryKey: normenKeys.series,
    queryFn: fetchSeries,
  });
}

export function useNormsQuery() {
  return useQuery({
    queryKey: normenKeys.norms,
    queryFn: fetchNorms,
  });
}

export function useNormQuery(id: number) {
  return useQuery({
    queryKey: normenKeys.norm(id),
    queryFn: () => fetchNorm(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useRenameGroupMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, input }: { code: number; input: UpdateGroupInput }) =>
      renameGroupRequest(code, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.groups });
    },
  });
}

export function useCreateSeriesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSeriesRequest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.series });
    },
  });
}

export function useUpdateSeriesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, input }: { code: number; input: UpdateSeriesInput }) =>
      updateSeriesRequest(code, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.series });
    },
  });
}

export function useDeleteSeriesMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSeriesRequest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.series });
    },
  });
}

export function useCreateNormMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createNormRequest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.all });
    },
  });
}

export function useUpdateNormMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateNormInput }) =>
      updateNormRequest(id, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(normenKeys.norm(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: normenKeys.norms });
      void queryClient.invalidateQueries({ queryKey: normenKeys.series });
    },
  });
}

export function useDeleteNormMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteNormRequest,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: normenKeys.all });
    },
  });
}
