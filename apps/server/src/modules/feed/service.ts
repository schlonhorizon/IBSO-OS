import {
  type CreateFeedPostOutput,
  type EventType,
  extractMentionHandles,
  FEED_REACTION_TYPES,
  type FeedActivityItem,
  type FeedMention,
  type FeedNotice,
  type FeedPost,
  type FeedPostsResponse,
  type FeedProfile,
  type FeedReactionSummary,
  type FeedReactionType,
  type FeedThread,
  type FeedToggleReactionResponse,
  feedNoticeSchema,
  matchMentionProfile,
  type SessionProfile,
  type UpdateFeedPostOutput,
} from "@ibso/shared";
import { and, asc, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import type { createEventEmitter } from "../../core/events.ts";
import type { AppDatabase } from "../../db/client.ts";
import { events, profiles, type StoredEvent } from "../../db/schema.ts";
import { feedReadStates, mentions, posts, reactions } from "./schema.ts";

export class FeedError extends Error {
  readonly status: 400 | 403 | 404;
  readonly code: string;

  constructor(status: 400 | 403 | 404, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type ProfileRow = typeof profiles.$inferSelect;
type PostRow = typeof posts.$inferSelect;
type ReactionRow = typeof reactions.$inferSelect;
type MentionRow = typeof mentions.$inferSelect;

const ACTIVITY_EVENT_TYPES: readonly EventType[] = [
  "norm.created",
  "norm.updated",
  "norm.deleted",
  "series.created",
  "group.renamed",
  "profile.created",
  "profile.updated",
  "werk.commissioned",
];

function toFeedProfile(row: ProfileRow): FeedProfile {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    photo: row.photo,
    isAdmin: row.isAdmin,
    isFun: row.isFun,
  };
}

function toFeedMention(profile: FeedProfile): FeedMention {
  return {
    id: profile.id,
    slug: profile.slug,
    name: profile.name,
  };
}

function loadProfileMap(db: AppDatabase): {
  list: FeedProfile[];
  byId: Map<number, FeedProfile>;
} {
  const rows = db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.isFun), asc(profiles.id))
    .all();
  const list = rows.map(toFeedProfile);
  const byId = new Map(list.map((profile) => [profile.id, profile]));
  return { list, byId };
}

function buildReactionSummaries(
  postReactions: readonly ReactionRow[],
  profileById: ReadonlyMap<number, FeedProfile>,
  viewerProfileId: number,
): FeedReactionSummary[] {
  return FEED_REACTION_TYPES.map((type) => {
    const matching = postReactions.filter((row) => row.type === type);
    const reactors: FeedMention[] = [];
    for (const row of matching) {
      const profile = profileById.get(row.profileId);
      if (profile) {
        reactors.push(toFeedMention(profile));
      }
    }
    return {
      type,
      count: matching.length,
      reactedByMe: matching.some((row) => row.profileId === viewerProfileId),
      reactors,
    };
  });
}

function buildMentionList(
  postMentions: readonly MentionRow[],
  profileById: ReadonlyMap<number, FeedProfile>,
): FeedMention[] {
  const result: FeedMention[] = [];
  for (const row of postMentions) {
    const profile = profileById.get(row.profileId);
    if (profile) {
      result.push(toFeedMention(profile));
    }
  }
  return result;
}

function resolveRootId(
  post: PostRow,
  postById: ReadonlyMap<number, PostRow>,
): number {
  let current = post;
  const visited = new Set<number>([current.id]);
  while (current.parentId !== null) {
    const parent = postById.get(current.parentId);
    if (!parent || visited.has(parent.id)) {
      break;
    }
    visited.add(parent.id);
    current = parent;
  }
  return current.id;
}

function loadPostNotices(db: AppDatabase, postId?: number) {
  const notices = new Map<number, FeedNotice>();
  const rows = db
    .select({ postId: events.subjectId, data: events.data })
    .from(events)
    .where(
      and(
        eq(events.type, "feed.post_created"),
        postId === undefined ? undefined : eq(events.subjectId, postId),
        sql`json_type(${events.data}, '$.notice') = 'object'`,
      ),
    )
    .all();
  for (const row of rows) {
    if (row.postId === null) continue;
    const parsed = feedNoticeSchema.safeParse(row.data.notice);
    if (parsed.success) notices.set(row.postId, parsed.data);
  }
  return notices;
}

function hydratePost(
  row: PostRow,
  postById: ReadonlyMap<number, PostRow>,
  profileById: ReadonlyMap<number, FeedProfile>,
  reactionsByPostId: ReadonlyMap<number, ReactionRow[]>,
  mentionsByPostId: ReadonlyMap<number, MentionRow[]>,
  viewerProfileId: number,
  notices: ReadonlyMap<number, FeedNotice>,
): FeedPost | null {
  const author = profileById.get(row.authorId);
  if (!author) {
    return null;
  }

  let replyToAuthor: FeedMention | null = null;
  if (row.parentId !== null) {
    const parent = postById.get(row.parentId);
    if (parent && parent.parentId !== null) {
      const parentAuthor = profileById.get(parent.authorId);
      if (parentAuthor) {
        replyToAuthor = toFeedMention(parentAuthor);
      }
    }
  }

  return {
    id: row.id,
    parentId: row.parentId,
    body: row.body,
    notice: notices.get(row.id),
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    author,
    replyToAuthor,
    mentions: buildMentionList(mentionsByPostId.get(row.id) ?? [], profileById),
    reactions: buildReactionSummaries(
      reactionsByPostId.get(row.id) ?? [],
      profileById,
      viewerProfileId,
    ),
  };
}

function buildThreads(
  db: AppDatabase,
  viewerProfileId: number,
): { threads: FeedThread[]; profiles: FeedProfile[] } {
  const { list: profileList, byId: profileById } = loadProfileMap(db);
  const allPosts = db
    .select()
    .from(posts)
    .orderBy(asc(posts.createdAt), asc(posts.id))
    .all();

  if (allPosts.length === 0) {
    return { threads: [], profiles: profileList };
  }

  const notices = loadPostNotices(db);
  const allReactions = db
    .select()
    .from(reactions)
    .orderBy(asc(reactions.createdAt), asc(reactions.id))
    .all();
  const allMentions = db
    .select()
    .from(mentions)
    .orderBy(asc(mentions.id))
    .all();

  const postById = new Map(allPosts.map((row) => [row.id, row]));
  const reactionsByPostId = new Map<number, ReactionRow[]>();
  for (const row of allReactions) {
    const bucket = reactionsByPostId.get(row.postId) ?? [];
    bucket.push(row);
    reactionsByPostId.set(row.postId, bucket);
  }

  const mentionsByPostId = new Map<number, MentionRow[]>();
  for (const row of allMentions) {
    const bucket = mentionsByPostId.get(row.postId) ?? [];
    bucket.push(row);
    mentionsByPostId.set(row.postId, bucket);
  }

  const repliesByRootId = new Map<number, FeedPost[]>();
  const rootRows: PostRow[] = [];

  for (const row of allPosts) {
    if (row.parentId === null) {
      rootRows.push(row);
      continue;
    }
    const hydrated = hydratePost(
      row,
      postById,
      profileById,
      reactionsByPostId,
      mentionsByPostId,
      viewerProfileId,
      notices,
    );
    if (!hydrated) {
      continue;
    }
    const rootId = resolveRootId(row, postById);
    const bucket = repliesByRootId.get(rootId) ?? [];
    bucket.push(hydrated);
    repliesByRootId.set(rootId, bucket);
  }

  const threads: FeedThread[] = [];
  for (const root of rootRows) {
    const hydratedRoot = hydratePost(
      root,
      postById,
      profileById,
      reactionsByPostId,
      mentionsByPostId,
      viewerProfileId,
      notices,
    );
    if (!hydratedRoot) {
      continue;
    }
    threads.push({
      ...hydratedRoot,
      replies: repliesByRootId.get(root.id) ?? [],
    });
  }

  threads.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);

  return { threads, profiles: profileList };
}

function hydrateSinglePost(
  db: AppDatabase,
  postId: number,
  viewerProfileId: number,
): FeedPost {
  const row = db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!row) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const { byId: profileById } = loadProfileMap(db);
  const postById = new Map<number, PostRow>([[row.id, row]]);
  if (row.parentId !== null) {
    const parent = db
      .select()
      .from(posts)
      .where(eq(posts.id, row.parentId))
      .get();
    if (parent) {
      postById.set(parent.id, parent);
    }
  }

  const postReactions = db
    .select()
    .from(reactions)
    .where(eq(reactions.postId, postId))
    .orderBy(asc(reactions.createdAt), asc(reactions.id))
    .all();
  const postMentions = db
    .select()
    .from(mentions)
    .where(eq(mentions.postId, postId))
    .orderBy(asc(mentions.id))
    .all();

  const hydrated = hydratePost(
    row,
    postById,
    profileById,
    new Map([[postId, postReactions]]),
    new Map([[postId, postMentions]]),
    viewerProfileId,
    loadPostNotices(db, postId),
  );
  if (!hydrated) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }
  return hydrated;
}

function resolveMentionedProfileIds(
  body: string,
  allProfiles: readonly FeedProfile[],
): number[] {
  const handles = extractMentionHandles(body);
  const ids = new Set<number>();
  for (const handle of handles) {
    const matched = matchMentionProfile(handle, allProfiles);
    if (matched) {
      ids.add(matched.id);
    }
  }
  return Array.from(ids);
}

export function listFeedPosts(
  db: AppDatabase,
  viewerProfileId: number,
): FeedPostsResponse {
  return buildThreads(db, viewerProfileId);
}

export function getFeedThread(
  db: AppDatabase,
  postId: number,
  viewerProfileId: number,
): FeedThread {
  if (!Number.isInteger(postId) || postId <= 0) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const target = db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!target) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const { threads } = buildThreads(db, viewerProfileId);
  const thread = threads.find(
    (item) =>
      item.id === postId || item.replies.some((reply) => reply.id === postId),
  );
  if (!thread) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }
  return thread;
}

export function createFeedPost(
  db: AppDatabase,
  authorId: number,
  input: CreateFeedPostOutput,
  emit: ReturnType<typeof createEventEmitter>,
): FeedPost {
  const { list: allProfiles } = loadProfileMap(db);
  const mentionIds = resolveMentionedProfileIds(input.body, allProfiles);

  const created = db.transaction((tx) => {
    if (input.parentId !== null) {
      const parent = tx
        .select({ id: posts.id })
        .from(posts)
        .where(eq(posts.id, input.parentId))
        .get();
      if (!parent) {
        throw new FeedError(
          404,
          "post_not_found",
          "Der Beitrag, auf den geantwortet werden soll, wurde nicht gefunden.",
        );
      }
    }

    const inserted = tx
      .insert(posts)
      .values({
        authorId,
        parentId: input.parentId,
        body: input.body,
        createdAt: new Date().toISOString(),
      })
      .returning()
      .get();

    if (mentionIds.length > 0) {
      tx.insert(mentions)
        .values(
          mentionIds.map((profileId) => ({
            postId: inserted.id,
            profileId,
          })),
        )
        .onConflictDoNothing()
        .run();
    }

    emit(
      "feed.post_created",
      {
        actorId: authorId,
        subjectType: "post",
        subjectId: inserted.id,
        data: { postId: inserted.id, parentId: inserted.parentId, mentionIds },
      },
      { body: input.body },
    );
    return inserted;
  });

  return hydrateSinglePost(db, created.id, authorId);
}

export function updateFeedPost(
  db: AppDatabase,
  postId: number,
  actor: Pick<SessionProfile, "id" | "isAdmin">,
  input: UpdateFeedPostOutput,
): { post: FeedPost; mentionIds: number[] } {
  if (!Number.isInteger(postId) || postId <= 0) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const existing = db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!existing) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  if (existing.authorId !== actor.id && !actor.isAdmin) {
    throw new FeedError(
      403,
      "forbidden",
      "Nur der Autor oder die Verwaltung darf diesen Beitrag bearbeiten.",
    );
  }

  const { list: allProfiles } = loadProfileMap(db);
  const mentionIds = resolveMentionedProfileIds(input.body, allProfiles);

  db.transaction((tx) => {
    tx.update(posts)
      .set({
        body: input.body,
        editedAt: new Date().toISOString(),
      })
      .where(eq(posts.id, postId))
      .run();

    tx.delete(mentions).where(eq(mentions.postId, postId)).run();
    if (mentionIds.length > 0) {
      tx.insert(mentions)
        .values(
          mentionIds.map((profileId) => ({
            postId,
            profileId,
          })),
        )
        .onConflictDoNothing()
        .run();
    }
  });

  return {
    post: hydrateSinglePost(db, postId, actor.id),
    mentionIds,
  };
}

export function deleteFeedPost(
  db: AppDatabase,
  postId: number,
  actor: Pick<SessionProfile, "id" | "isAdmin">,
): { id: number; parentId: number | null; authorId: number } {
  if (!Number.isInteger(postId) || postId <= 0) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const existing = db.select().from(posts).where(eq(posts.id, postId)).get();
  if (!existing) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  if (existing.authorId !== actor.id && !actor.isAdmin) {
    throw new FeedError(
      403,
      "forbidden",
      "Nur der Autor oder die Verwaltung darf diesen Beitrag löschen.",
    );
  }

  db.delete(posts).where(eq(posts.id, postId)).run();

  return {
    id: existing.id,
    parentId: existing.parentId,
    authorId: existing.authorId,
  };
}

export function toggleFeedReaction(
  db: AppDatabase,
  postId: number,
  profileId: number,
  type: FeedReactionType,
): FeedToggleReactionResponse {
  if (!Number.isInteger(postId) || postId <= 0) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const existingPost = db
    .select({ id: posts.id })
    .from(posts)
    .where(eq(posts.id, postId))
    .get();
  if (!existingPost) {
    throw new FeedError(404, "post_not_found", "Beitrag nicht gefunden.");
  }

  const active = db.transaction((tx) => {
    const existing = tx
      .select({ id: reactions.id })
      .from(reactions)
      .where(
        and(
          eq(reactions.postId, postId),
          eq(reactions.profileId, profileId),
          eq(reactions.type, type),
        ),
      )
      .get();

    if (existing) {
      tx.delete(reactions).where(eq(reactions.id, existing.id)).run();
      return false;
    }

    tx.insert(reactions)
      .values({
        postId,
        profileId,
        type,
      })
      .run();
    return true;
  });

  const { byId: profileById } = loadProfileMap(db);
  const postReactions = db
    .select()
    .from(reactions)
    .where(eq(reactions.postId, postId))
    .orderBy(asc(reactions.createdAt), asc(reactions.id))
    .all();

  return {
    postId,
    type,
    active,
    reactions: buildReactionSummaries(postReactions, profileById, profileId),
  };
}

function readStringField(
  data: Record<string, unknown>,
  key: string,
): string | null {
  const value = data[key];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function readNumberField(
  data: Record<string, unknown>,
  key: string,
): number | null {
  const value = data[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatActivityEvent(
  event: StoredEvent,
  profileById: ReadonlyMap<number, FeedProfile>,
): FeedActivityItem | null {
  const actor =
    event.actorId !== null ? (profileById.get(event.actorId) ?? null) : null;
  const data =
    event.data && typeof event.data === "object"
      ? (event.data as Record<string, unknown>)
      : {};

  switch (event.type) {
    case "norm.created":
    case "norm.updated":
    case "norm.deleted": {
      const ibsoId =
        readStringField(data, "ibsoId") ??
        (readNumberField(data, "number") !== null
          ? `IBSO ${readNumberField(data, "number")}`
          : "Norm");
      const title = readStringField(data, "title");
      const verb =
        event.type === "norm.created"
          ? "angelegt"
          : event.type === "norm.updated"
            ? "bearbeitet"
            : "gelöscht";
      const titlePart = title ? ` „${title}“` : "";
      return {
        id: event.id,
        type: event.type,
        category: "norm",
        categoryLabel: "Norm",
        summary: `hat die Norm ${ibsoId}${titlePart} ${verb}.`,
        targetLabel: ibsoId,
        targetPath:
          event.type !== "norm.deleted" && event.subjectId
            ? `/norm/${event.subjectId}`
            : null,
        actor,
        createdAt: event.createdAt,
      };
    }

    case "series.created": {
      const code = readNumberField(data, "code") ?? event.subjectId;
      const title = readStringField(data, "title");
      const label = code !== null ? `IBSO ${code}` : "Neue Reihe";
      const titlePart = title ? ` „${title}“` : "";
      return {
        id: event.id,
        type: event.type,
        category: "series",
        categoryLabel: "Reihe",
        summary: `hat die Reihe ${label}${titlePart} angelegt.`,
        targetLabel: label,
        targetPath:
          code !== null ? `/verzeichnis?reihe=${code}` : "/verzeichnis",
        actor,
        createdAt: event.createdAt,
      };
    }

    case "group.renamed": {
      const code = readNumberField(data, "code") ?? event.subjectId;
      const title = readStringField(data, "title");
      const label =
        code !== null ? `IBSO ${String(code).slice(0, 1)}XXX` : "Hauptgruppe";
      const titlePart = title ? ` in „${title}“` : "";
      return {
        id: event.id,
        type: event.type,
        category: "group",
        categoryLabel: "Hauptgruppe",
        summary: `hat Hauptgruppe ${label}${titlePart} umbenannt.`,
        targetLabel: label,
        targetPath: "/verzeichnis",
        actor,
        createdAt: event.createdAt,
      };
    }

    case "profile.created": {
      const subjectProfile =
        event.subjectId !== null
          ? (profileById.get(event.subjectId) ?? null)
          : null;
      const name = subjectProfile?.name ?? readStringField(data, "name");
      const slug = subjectProfile?.slug ?? readStringField(data, "slug");
      return {
        id: event.id,
        type: event.type,
        category: "profile",
        categoryLabel: "Team",
        summary: name
          ? `hat das Profil „${name}“ neu eingestellt.`
          : "hat ein neues Profil eingestellt.",
        targetLabel: name,
        targetPath: slug ? `/profil/${encodeURIComponent(slug)}` : "/team",
        actor,
        createdAt: event.createdAt,
      };
    }

    case "profile.updated": {
      const subjectProfile =
        event.subjectId !== null
          ? (profileById.get(event.subjectId) ?? null)
          : null;
      const name = subjectProfile?.name ?? readStringField(data, "name");
      const slug = subjectProfile?.slug ?? readStringField(data, "slug");
      const status = readStringField(data, "status");
      const statusPart = status ? ` (Status: ${status})` : "";
      return {
        id: event.id,
        type: event.type,
        category: "profile",
        categoryLabel: "Team",
        summary: name
          ? `hat die Akte von ${name} aktualisiert${statusPart}.`
          : `hat eine Personalakte aktualisiert${statusPart}.`,
        targetLabel: name,
        targetPath: slug ? `/profil/${encodeURIComponent(slug)}` : "/team",
        actor,
        createdAt: event.createdAt,
      };
    }

    case "werk.commissioned": {
      const name = readStringField(data, "name") ?? "Werk";
      return {
        id: event.id,
        type: event.type,
        category: "werk",
        categoryLabel: "Werk",
        summary: `Werk ${name} wurde amtlich in Betrieb genommen.`,
        targetLabel: name,
        targetPath:
          event.subjectId !== null ? `/werke/${event.subjectId}` : "/werke",
        actor: null,
        createdAt: event.createdAt,
      };
    }

    default:
      return null;
  }
}

export function listFeedActivity(
  db: AppDatabase,
  rawLimit = 50,
): { items: FeedActivityItem[] } {
  const limit = Number.isInteger(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 100)
    : 50;

  const { byId: profileById } = loadProfileMap(db);
  const rows = db
    .select()
    .from(events)
    .where(inArray(events.type, [...ACTIVITY_EVENT_TYPES]))
    .orderBy(desc(events.createdAt), desc(events.id))
    .limit(limit)
    .all();

  const items: FeedActivityItem[] = [];
  for (const row of rows) {
    const formatted = formatActivityEvent(row, profileById);
    if (formatted) {
      items.push(formatted);
    }
  }
  return { items };
}

export function deleteFeedActivity(
  db: AppDatabase,
  eventId: number,
  actor: Pick<SessionProfile, "id" | "isAdmin">,
  emit: ReturnType<typeof createEventEmitter>,
): {
  id: number;
  type: EventType;
  actorId: number | null;
  subjectType: string | null;
  subjectId: number | null;
} {
  if (!actor.isAdmin) {
    throw new FeedError(
      403,
      "forbidden",
      "Nur die Verwaltung darf Meldungen löschen.",
    );
  }

  if (!Number.isInteger(eventId) || eventId <= 0) {
    throw new FeedError(404, "activity_not_found", "Meldung nicht gefunden.");
  }

  return db.transaction((tx) => {
    const existing = tx
      .select()
      .from(events)
      .where(
        and(
          eq(events.id, eventId),
          inArray(events.type, [...ACTIVITY_EVENT_TYPES]),
        ),
      )
      .get();

    if (!existing) {
      throw new FeedError(404, "activity_not_found", "Meldung nicht gefunden.");
    }

    // Audit-Ereignis vor dem Löschen in derselben Transaktion schreiben,
    // damit SQLite die höchste gelöschte Ereignis-ID nicht neu vergibt.
    emit("feed.activity_deleted", {
      actorId: actor.id,
      subjectType: "event",
      subjectId: existing.id,
      data: {
        eventId: existing.id,
        deletedType: existing.type,
        deletedActorId: existing.actorId,
        deletedSubjectType: existing.subjectType,
        deletedSubjectId: existing.subjectId,
      },
    });

    tx.delete(events).where(eq(events.id, existing.id)).run();

    return {
      id: existing.id,
      type: existing.type as EventType,
      actorId: existing.actorId,
      subjectType: existing.subjectType,
      subjectId: existing.subjectId,
    };
  });
}

/**
 * Zählt echte Feed-Beiträge anderer Profile nach dem Lesestand. Ohne Lesestand
 * gilt die Anlage des Profils als Stand. Aktivitätsmeldungen liegen in `events`
 * und zählen nicht.
 */
export function countUnreadFeedPosts(
  db: AppDatabase,
  profileId: number,
): number {
  const profile = db
    .select({ createdAt: profiles.createdAt })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .get();
  if (!profile) {
    return 0;
  }
  const state = db
    .select({ lastReadAt: feedReadStates.lastReadAt })
    .from(feedReadStates)
    .where(eq(feedReadStates.profileId, profileId))
    .get();
  const since = state?.lastReadAt ?? profile.createdAt;
  const row = db
    .select({ count: sql<number>`count(*)` })
    .from(posts)
    .where(and(ne(posts.authorId, profileId), gt(posts.createdAt, since)))
    .get();
  return row?.count ?? 0;
}

export function markFeedRead(db: AppDatabase, profileId: number): void {
  const now = new Date().toISOString();
  db.insert(feedReadStates)
    .values({ profileId, lastReadAt: now })
    .onConflictDoUpdate({
      target: feedReadStates.profileId,
      set: { lastReadAt: now },
    })
    .run();
}
