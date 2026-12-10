import type { AppType } from "@ibso/server";
import {
  type CreateFeedPostInput,
  FEED_UNREAD_POLL_MS,
  type FeedActivityResponse,
  type FeedDeleteActivityResponse,
  type FeedDeletePostResponse,
  type FeedNormRef,
  type FeedPost,
  type FeedPostsResponse,
  type FeedReactionType,
  type FeedThread,
  type FeedToggleReactionResponse,
  type FeedUnreadResponse,
  feedActivityResponseSchema,
  feedDeleteActivityResponseSchema,
  feedDeletePostResponseSchema,
  feedNormRefSchema,
  feedPostSchema,
  feedPostsResponseSchema,
  feedThreadSchema,
  feedToggleReactionResponseSchema,
  feedUnreadResponseSchema,
  type UpdateFeedPostInput,
} from "@ibso/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { hc } from "hono/client";

const api = hc<AppType>("/", {
  fetch: (input: RequestInfo | URL, init?: RequestInit) =>
    globalThis.fetch(input, init),
});

export const feedKeys = {
  all: ["feed"] as const,
  posts: ["feed", "posts"] as const,
  thread: (id: number) => ["feed", "thread", id] as const,
  activity: ["feed", "activity"] as const,
  norms: ["feed", "norms"] as const,
};

async function readErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = (await response.json()) as {
      error?: { message?: string };
    };
    if (typeof payload?.error?.message === "string" && payload.error.message) {
      return payload.error.message;
    }
  } catch {
    // Fallback below when response is not JSON
  }
  return fallback;
}

export async function fetchFeedPosts(): Promise<FeedPostsResponse> {
  const response = await api.api.feed.posts.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Beiträge konnten nicht geladen werden.",
      ),
    );
  }
  return feedPostsResponseSchema.parse(await response.json());
}

export async function fetchFeedThread(id: number): Promise<FeedThread> {
  const response = await api.api.feed.posts[":id"].$get({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Diskussionsfaden konnte nicht geladen werden.",
      ),
    );
  }
  return feedThreadSchema.parse(await response.json());
}

export async function createFeedPost(
  input: CreateFeedPostInput,
): Promise<FeedPost> {
  const response = await api.api.feed.posts.$post({ json: input });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Beitrag konnte nicht gespeichert werden.",
      ),
    );
  }
  return feedPostSchema.parse(await response.json());
}

export async function updateFeedPost(
  id: number,
  input: UpdateFeedPostInput,
): Promise<FeedPost> {
  const response = await api.api.feed.posts[":id"].$put({
    param: { id: String(id) },
    json: input,
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Beitrag konnte nicht aktualisiert werden.",
      ),
    );
  }
  return feedPostSchema.parse(await response.json());
}

export async function deleteFeedPost(
  id: number,
): Promise<FeedDeletePostResponse> {
  const response = await api.api.feed.posts[":id"].$delete({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Beitrag konnte nicht gelöscht werden.",
      ),
    );
  }
  return feedDeletePostResponseSchema.parse(await response.json());
}

export async function toggleFeedReaction(
  id: number,
  type: FeedReactionType,
): Promise<FeedToggleReactionResponse> {
  const response = await api.api.feed.posts[":id"].reactions.$post({
    param: { id: String(id) },
    json: { type },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Reaktion konnte nicht gespeichert werden.",
      ),
    );
  }
  return feedToggleReactionResponseSchema.parse(await response.json());
}

export async function fetchFeedActivity(): Promise<FeedActivityResponse> {
  const response = await api.api.feed.activity.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die automatischen Meldungen konnten nicht geladen werden.",
      ),
    );
  }
  return feedActivityResponseSchema.parse(await response.json());
}

export async function deleteFeedActivity(
  id: number,
): Promise<FeedDeleteActivityResponse> {
  const response = await api.api.feed.activity[":id"].$delete({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Meldung konnte nicht gelöscht werden.",
      ),
    );
  }
  return feedDeleteActivityResponseSchema.parse(await response.json());
}

/**
 * Lädt Norm-Referenzen über die Normen-API (/api/normen/norms),
 * um #1101 direkt auf /norm/:id verlinken zu können (ohne Cross-Modul-Import).
 */
export async function fetchFeedNormRefs(): Promise<FeedNormRef[]> {
  const response = await api.api.normen.norms.$get();
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    return [];
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!Array.isArray(payload)) {
    return [];
  }
  const parsed = feedNormRefSchema.array().safeParse(payload);
  return parsed.success ? parsed.data : [];
}

export function useFeedPostsQuery() {
  return useQuery({
    queryKey: feedKeys.posts,
    queryFn: fetchFeedPosts,
  });
}

export function useFeedThreadQuery(id: number) {
  return useQuery({
    queryKey: feedKeys.thread(id),
    queryFn: () => fetchFeedThread(id),
    enabled: id > 0,
  });
}

export function useFeedActivityQuery(enabled = true) {
  return useQuery({
    queryKey: feedKeys.activity,
    queryFn: fetchFeedActivity,
    enabled,
  });
}

export function useFeedNormRefsQuery() {
  return useQuery({
    queryKey: feedKeys.norms,
    queryFn: fetchFeedNormRefs,
    staleTime: 60_000,
  });
}

export function useCreateFeedPostMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFeedPostInput) => createFeedPost(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: feedKeys.all });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("ibso:feed-post-created"));
      }
    },
  });
}

export function useUpdateFeedPostMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateFeedPostInput }) =>
      updateFeedPost(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: feedKeys.all });
    },
  });
}

export function useDeleteFeedPostMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteFeedPost(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: feedKeys.all });
    },
  });
}

export function useDeleteFeedActivityMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteFeedActivity(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: feedKeys.activity });
    },
  });
}

export function useToggleFeedReactionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, type }: { id: number; type: FeedReactionType }) =>
      toggleFeedReaction(id, type),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: feedKeys.all });
    },
  });
}

async function fetchFeedUnread(): Promise<FeedUnreadResponse> {
  const response = await api.api.feed.unread.$get();
  if (!response.ok) {
    throw new Error("Ungelesene Beiträge konnten nicht geladen werden.");
  }
  return feedUnreadResponseSchema.parse(await response.json());
}

async function postFeedRead(): Promise<FeedUnreadResponse> {
  const response = await api.api.feed.read.$post();
  if (!response.ok) {
    throw new Error("Lesestand konnte nicht gespeichert werden.");
  }
  return feedUnreadResponseSchema.parse(await response.json());
}

export const feedUnreadKey = ["feed", "unread"] as const;

export function useFeedUnreadQuery() {
  return useQuery({
    queryKey: feedUnreadKey,
    queryFn: fetchFeedUnread,
    refetchInterval: FEED_UNREAD_POLL_MS,
  });
}

export function useMarkFeedReadMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postFeedRead,
    onSuccess: (data) => {
      queryClient.setQueryData(feedUnreadKey, data);
    },
  });
}
