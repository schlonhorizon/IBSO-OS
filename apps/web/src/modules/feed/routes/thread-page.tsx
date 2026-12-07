import type { FeedPostsResponse, SessionProfile } from "@ibso/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { sessionQueryKey } from "../../../core/auth/gate";
import { Button, EmptyState, ErrorState, LoadingState } from "../../../ui";
import { feedKeys, useFeedNormRefsQuery, useFeedThreadQuery } from "../api";
import { ThreadCard } from "../components/thread-card";

export function ThreadPage() {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const postId = rawId && /^\d+$/.test(rawId) ? Number.parseInt(rawId, 10) : 0;

  const currentProfile =
    queryClient.getQueryData<SessionProfile | null>(sessionQueryKey) ?? null;

  const threadQuery = useFeedThreadQuery(postId);
  const normsQuery = useFeedNormRefsQuery();

  const cachedFeed = queryClient.getQueryData<FeedPostsResponse>(
    feedKeys.posts,
  );
  const profiles = cachedFeed?.profiles ?? [];
  const norms = normsQuery.data ?? [];

  if (postId <= 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <EmptyState
          title="Beitrag nicht gefunden"
          description="Die angegebene Beitrags-ID ist ungültig."
          action={
            <Button variant="primary" asChild>
              <Link to="/feed">Zurück zum Feed</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/feed">
            <ArrowLeft
              className="h-3.5 w-3.5"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            Zurück zum Feed
          </Link>
        </Button>

        <h1 className="wrap-anywhere font-wider text-2xl font-black uppercase leading-[0.98] tracking-[-0.02em] text-fg sm:text-4xl">
          Diskussionsfaden
        </h1>
      </div>

      {threadQuery.isPending && (
        <LoadingState
          label="Diskussionsfaden wird geladen …"
          detail="Beitrag und Antworten werden abgerufen."
        />
      )}

      {threadQuery.isError &&
        (threadQuery.error.message.toLowerCase().includes("nicht gefunden") ? (
          <EmptyState
            title="Beitrag nicht gefunden"
            description="Dieser Beitrag existiert nicht oder wurde gelöscht."
            action={
              <Button variant="primary" asChild>
                <Link to="/feed">Zurück zum Feed</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Verbindung gestört"
            message={threadQuery.error.message}
            onRetry={() => void threadQuery.refetch()}
          />
        ))}

      {threadQuery.isSuccess && (
        <ThreadCard
          thread={threadQuery.data}
          currentProfile={currentProfile}
          profiles={profiles}
          norms={norms}
          onRootDeleted={() => navigate("/feed", { replace: true })}
          onReplyDeleted={(deletedId) => {
            if (deletedId === postId) {
              navigate(`/feed/${threadQuery.data.id}`, { replace: true });
            }
          }}
        />
      )}
    </div>
  );
}
