import {
  type ContributedTafel,
  type FeedThread,
  normalizeTafelInfo,
} from "@ibso/shared";
import { type ReactNode, useMemo } from "react";
import { useRegisterTafelContributions } from "../../core/tafel-slot";
import { useFeedPostsQuery } from "./api";
import { latestPosts } from "./hub-widget";

/** Höchstlänge des Beitragstexts auf der Tafel (inklusive Auslassungspunkt). */
export const FEED_TAFEL_BODY_MAX = 140;
/** Höchstlänge des Autornamens; Name, Trenner und Text bleiben unter den 160 Zeichen der Info-Tafel. */
export const FEED_TAFEL_NAME_MAX = 16;

function shorten(value: string, max: number): string {
  const chars = Array.from(value.replace(/\s+/g, " ").trim());
  if (chars.length <= max) return chars.join("");
  return `${chars
    .slice(0, max - 1)
    .join("")
    .trimEnd()}…`;
}

/**
 * Baut die Tafel „Mitgehört:“ aus dem letzten Beitrag eines Mitarbeiters.
 * Ohne Beitrag (oder mit leerem Text) entsteht keine Tafel. Die Feed-API
 * liefert keine automatischen Meldungen; Antworten zählen nicht.
 */
export function buildFeedTafel(
  threads: readonly FeedThread[],
): ContributedTafel | null {
  const [post] = latestPosts(threads, 1);
  if (!post) return null;
  const body = shorten(post.body, FEED_TAFEL_BODY_MAX);
  if (!body) return null;
  const name = shorten(post.author.name, FEED_TAFEL_NAME_MAX);
  return normalizeTafelInfo({
    id: "feed:mitgehoert",
    sourceId: "feed",
    format: "s",
    tone: "neon",
    title: "Mitgehört:",
    text: name ? `${name}: ${body}` : body,
    href: "/feed",
  });
}

/** Shell-Provider des Feeds: meldet die Tafel an und rendert sonst nur die Kinder. */
export function FeedTafelProvider({ children }: { children: ReactNode }) {
  const posts = useFeedPostsQuery();
  const threads = posts.data?.threads;
  const entries = useMemo<readonly ContributedTafel[]>(() => {
    const tafel = threads ? buildFeedTafel(threads) : null;
    return tafel ? [tafel] : [];
  }, [threads]);
  useRegisterTafelContributions("feed", entries);
  return <>{children}</>;
}
