import { z } from "zod";

export const FEED_POST_MAX_LENGTH = 140;

export const FEED_REACTION_TYPES = ["normgerecht", "abweichung"] as const;

export type FeedReactionType = (typeof FEED_REACTION_TYPES)[number];

export const FEED_REACTION_LABELS: Record<FeedReactionType, string> = {
  normgerecht: "Normgerecht",
  abweichung: "Nicht konform",
};

export const feedReactionTypeSchema = z.enum(FEED_REACTION_TYPES, {
  error: "Unbekannte Reaktion.",
});

export const feedPostBodySchema = z
  .string({ error: "Bitte einen Text eingeben." })
  .trim()
  .min(1, "Bitte einen Text eingeben.")
  .max(
    FEED_POST_MAX_LENGTH,
    `Ein Beitrag darf höchstens ${FEED_POST_MAX_LENGTH} Zeichen lang sein.`,
  );

export const createFeedPostSchema = z.object({
  body: feedPostBodySchema,
  parentId: z
    .number({ error: "Ungültige Beitrags-ID." })
    .int("Ungültige Beitrags-ID.")
    .positive("Ungültige Beitrags-ID.")
    .nullable()
    .optional()
    .default(null),
});

export type CreateFeedPostInput = z.input<typeof createFeedPostSchema>;
export type CreateFeedPostOutput = z.output<typeof createFeedPostSchema>;

export const updateFeedPostSchema = z.object({
  body: feedPostBodySchema,
});

export type UpdateFeedPostInput = z.input<typeof updateFeedPostSchema>;
export type UpdateFeedPostOutput = z.output<typeof updateFeedPostSchema>;

export const toggleFeedReactionSchema = z.object({
  type: feedReactionTypeSchema,
});

export type ToggleFeedReactionInput = z.input<typeof toggleFeedReactionSchema>;

export const feedProfileSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string(),
  name: z.string(),
  photo: z.string(),
  isAdmin: z.boolean(),
  isFun: z.boolean(),
});

export type FeedProfile = z.infer<typeof feedProfileSchema>;

export const feedMentionSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string(),
  name: z.string(),
});

export type FeedMention = z.infer<typeof feedMentionSchema>;

export const feedReactionSummarySchema = z.object({
  type: feedReactionTypeSchema,
  count: z.number().int().nonnegative(),
  reactedByMe: z.boolean(),
  reactors: z.array(feedMentionSchema),
});

export type FeedReactionSummary = z.infer<typeof feedReactionSummarySchema>;

export const feedNoticeSchema = z.object({
  kind: z.enum(["success", "error"]),
  message: z.string(),
});

export type FeedNotice = z.infer<typeof feedNoticeSchema>;

export const feedPostSchema = z.object({
  id: z.number().int().positive(),
  parentId: z.number().int().positive().nullable(),
  body: z.string(),
  notice: feedNoticeSchema.optional(),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  author: feedProfileSchema,
  replyToAuthor: feedMentionSchema.nullable(),
  mentions: z.array(feedMentionSchema),
  reactions: z.array(feedReactionSummarySchema),
});

export type FeedPost = z.infer<typeof feedPostSchema>;

export const feedThreadSchema = feedPostSchema.extend({
  replies: z.array(feedPostSchema),
});

export type FeedThread = z.infer<typeof feedThreadSchema>;

export const feedPostsResponseSchema = z.object({
  threads: z.array(feedThreadSchema),
  profiles: z.array(feedProfileSchema),
});

export type FeedPostsResponse = z.infer<typeof feedPostsResponseSchema>;

export const feedToggleReactionResponseSchema = z.object({
  postId: z.number().int().positive(),
  type: feedReactionTypeSchema,
  active: z.boolean(),
  reactions: z.array(feedReactionSummarySchema),
});

export type FeedToggleReactionResponse = z.infer<
  typeof feedToggleReactionResponseSchema
>;

export const feedDeletePostResponseSchema = z.object({
  ok: z.literal(true),
  id: z.number().int().positive(),
});

export type FeedDeletePostResponse = z.infer<
  typeof feedDeletePostResponseSchema
>;

export const feedDeleteActivityResponseSchema = feedDeletePostResponseSchema;

export type FeedDeleteActivityResponse = FeedDeletePostResponse;

export const feedActivityCategorySchema = z.enum([
  "norm",
  "series",
  "group",
  "profile",
  "werk",
]);

export type FeedActivityCategory = z.infer<typeof feedActivityCategorySchema>;

export const feedActivityItemSchema = z.object({
  id: z.number().int().positive(),
  type: z.string(),
  category: feedActivityCategorySchema,
  categoryLabel: z.string(),
  summary: z.string(),
  targetLabel: z.string().nullable(),
  targetPath: z.string().nullable(),
  actor: feedProfileSchema.nullable(),
  createdAt: z.string(),
});

export type FeedActivityItem = z.infer<typeof feedActivityItemSchema>;

export const feedActivityResponseSchema = z.object({
  items: z.array(feedActivityItemSchema),
});

export type FeedActivityResponse = z.infer<typeof feedActivityResponseSchema>;

export const feedNormRefSchema = z.object({
  id: z.number().int().positive(),
  number: z.number().int().positive(),
  part: z.number().int().nonnegative(),
  ibsoId: z.string(),
  title: z.string(),
});

export type FeedNormRef = z.infer<typeof feedNormRefSchema>;

export type FeedTextToken =
  | { type: "text"; raw: string }
  | { type: "mention"; raw: string; handle: string }
  | { type: "norm"; raw: string; number: number; part: number };

const TOKEN_PATTERN =
  /@([A-Za-z0-9ÄÖÜäöüß](?:[A-Za-z0-9ÄÖÜäöüß_-]*[A-Za-z0-9ÄÖÜäöüß])?)|#(\d{4})(?:-(\d+))?/g;
const PRECEDING_WORD_CHAR = /[A-Za-z0-9ÄÖÜäöüß._-]/;
const FOLLOWING_WORD_CHAR = /[A-Za-z0-9ÄÖÜäöüß_-]/;

export function tokenizeFeedText(text: string): FeedTextToken[] {
  const tokens: FeedTextToken[] = [];
  let cursor = 0;

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const start = match.index ?? 0;
    const raw = match[0];
    const end = start + raw.length;
    const prevChar = start > 0 ? text[start - 1] : "";
    const nextChar = end < text.length ? text[end] : "";

    const validBoundary =
      (!prevChar || !PRECEDING_WORD_CHAR.test(prevChar)) &&
      (!nextChar || !FOLLOWING_WORD_CHAR.test(nextChar));

    if (!validBoundary) {
      continue;
    }

    if (start > cursor) {
      tokens.push({ type: "text", raw: text.slice(cursor, start) });
    }

    const handle = match[1];
    const normDigits = match[2];
    const partDigits = match[3];

    if (handle) {
      tokens.push({ type: "mention", raw, handle });
    } else if (normDigits) {
      tokens.push({
        type: "norm",
        raw,
        number: Number.parseInt(normDigits, 10),
        part: partDigits ? Number.parseInt(partDigits, 10) : 0,
      });
    }

    cursor = end;
  }

  if (cursor < text.length) {
    tokens.push({ type: "text", raw: text.slice(cursor) });
  }

  return tokens;
}

export function extractMentionHandles(text: string): string[] {
  const handles: string[] = [];
  const seen = new Set<string>();
  for (const token of tokenizeFeedText(text)) {
    if (token.type !== "mention") {
      continue;
    }
    const key = token.handle.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      handles.push(token.handle);
    }
  }
  return handles;
}

export function matchMentionProfile<
  T extends Pick<FeedProfile, "id" | "slug" | "name">,
>(handle: string, profiles: readonly T[]): T | null {
  const key = handle.trim().toLowerCase();
  if (!key) {
    return null;
  }

  const bySlug = profiles.find((p) => p.slug.toLowerCase() === key);
  if (bySlug) {
    return bySlug;
  }

  const byName = profiles.find((p) => p.name.trim().toLowerCase() === key);
  if (byName) {
    return byName;
  }

  const byFirstWord = profiles.filter((p) => {
    const first = p.name.trim().split(/\s+/)[0]?.toLowerCase();
    return first === key;
  });
  if (byFirstWord.length === 1) {
    return byFirstWord[0] ?? null;
  }

  return null;
}

export const FEED_UNREAD_POLL_MS = 30_000;

export const feedUnreadResponseSchema = z.object({
  count: z.number().int().nonnegative(),
});

export type FeedUnreadResponse = z.infer<typeof feedUnreadResponseSchema>;

/** Text im Abzeichen: leer bei 0, 1–9, ab 10 „9+“. */
export function formatFeedUnreadBadge(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  return count > 9 ? "9+" : String(Math.floor(count));
}
