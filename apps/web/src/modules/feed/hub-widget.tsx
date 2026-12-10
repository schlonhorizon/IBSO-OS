import type { FeedThread } from "@ibso/shared";
import { MessageSquare } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  useToast,
} from "../../ui";
import {
  useCreateFeedPostMutation,
  useFeedPostsQuery,
  useFeedUnreadQuery,
} from "./api";
import { PostComposer } from "./components/post-composer";
import { formatFeedTimestamp } from "./utils";

/** Anzahl der Beiträge im Hub-Widget. */
export const FEED_HUB_POST_COUNT = 5;

function unreadLabel(count: number): string {
  return `${count} ungelesene${count === 1 ? "r Beitrag" : " Beiträge"}`;
}

/** Neueste Beiträge zuerst; Antworten zählen nicht, die API liefert keine automatischen Meldungen. */
export function latestPosts(
  threads: readonly FeedThread[],
  limit = FEED_HUB_POST_COUNT,
): FeedThread[] {
  return [...threads]
    .sort(
      (a, b) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id,
    )
    .slice(0, limit);
}

/** Kennzahl der Feed-Kachel: ungelesene Beiträge (gleiche Quelle wie die Kopfleiste). */
export function FeedTileMetric() {
  const unread = useFeedUnreadQuery();
  if (unread.isError) return <span>Kennzahl nicht verfügbar</span>;
  if (!unread.data) return <span>Wird geladen …</span>;
  return <span data-feed-hub-metric="">{unreadLabel(unread.data.count)}</span>;
}

/** Hub-Widget: letzte Beiträge, Ungelesen-Zähler und Schnell-Eingabe (140 Zeichen). */
export function FeedHubWidget() {
  const { toast } = useToast();
  const posts = useFeedPostsQuery();
  const unread = useFeedUnreadQuery();
  const createPost = useCreateFeedPostMutation();
  const latest = useMemo(
    () => latestPosts(posts.data?.threads ?? []),
    [posts.data],
  );
  const count = unread.data?.count ?? 0;

  async function handleCreate(body: string) {
    await createPost.mutateAsync({ body, parentId: null });
    toast({ title: "Beitrag veröffentlicht", variant: "success" });
  }

  return (
    <Panel accent="orange" className="h-full p-4 sm:p-6">
      <PanelHeader>
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-5 w-5 text-accent"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <PanelTitle>Funkverkehr</PanelTitle>
        </div>
        <Badge
          variant={count > 0 ? "accent" : "neutral"}
          data-feed-hub-unread=""
        >
          {count > 0 ? unreadLabel(count) : "Alles gelesen"}
        </Badge>
      </PanelHeader>

      <div className="space-y-4">
        {posts.isPending ? (
          <LoadingState label="Beiträge werden geladen …" />
        ) : posts.isError ? (
          <ErrorState
            title="Beiträge nicht erreichbar"
            message={posts.error.message}
            onRetry={() => void posts.refetch()}
          />
        ) : latest.length ? (
          <section aria-label="Neueste Beiträge">
            <ol className="divide-y divide-line-soft">
              {latest.map((post) => (
                <li
                  key={post.id}
                  data-feed-hub-post=""
                  className="space-y-1 px-2 py-2"
                >
                  <p className="flex flex-wrap items-baseline gap-x-2 font-mono text-xs font-bold text-fg-faint">
                    <span className="uppercase text-accent">
                      {post.author.name}
                    </span>
                    <time dateTime={post.createdAt}>
                      {formatFeedTimestamp(post.createdAt)}
                    </time>
                  </p>
                  <p className="wrap-anywhere text-sm text-fg">{post.body}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <EmptyState title="Noch keine Beiträge" />
        )}

        <PostComposer
          compact
          label="Kurzmeldung"
          placeholder="Was liegt im Werk an?"
          submitLabel="Posten"
          hint="Nur Text, maximal 140 Zeichen."
          isPending={createPost.isPending}
          onSubmit={handleCreate}
        />

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" asChild>
            <Link to="/feed">
              <MessageSquare
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Zum Feed
            </Link>
          </Button>
        </div>
      </div>
    </Panel>
  );
}
