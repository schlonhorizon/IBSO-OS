import type { SessionProfile } from "@ibso/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { sessionQueryKey } from "../../../core/auth/gate";
import { useCreateIntent } from "../../../core/create-intent";
import {
  Avatar,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  SegmentedControl,
  useToast,
} from "../../../ui";
import {
  useCreateFeedPostMutation,
  useFeedActivityQuery,
  useFeedNormRefsQuery,
  useFeedPostsQuery,
} from "../api";
import { ActivityList } from "../components/activity-list";
import { PostComposer } from "../components/post-composer";
import { ThreadCard } from "../components/thread-card";

type FeedTab = "menschen" | "system";

const FEED_TABS: ReadonlyArray<{ value: FeedTab; label: string }> = [
  { value: "menschen", label: "Beiträge" },
  { value: "system", label: "Meldungen" },
];

export function FeedPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const currentProfile =
    queryClient.getQueryData<SessionProfile | null>(sessionQueryKey) ?? null;

  const [focusRequest, setFocusRequest] = useState(0);
  useCreateIntent((next) => {
    next.delete("reiter");
    setFocusRequest((count) => count + 1);
  });

  const activeTab: FeedTab =
    searchParams.get("reiter") === "meldungen" ? "system" : "menschen";

  const postsQuery = useFeedPostsQuery();
  const activityQuery = useFeedActivityQuery(activeTab === "system");
  const normsQuery = useFeedNormRefsQuery();
  const createMutation = useCreateFeedPostMutation();

  function handleTabChange(next: FeedTab) {
    const params = new URLSearchParams(searchParams);
    if (next === "system") {
      params.set("reiter", "meldungen");
    } else {
      params.delete("reiter");
    }
    setSearchParams(params, { replace: true });
  }

  async function handleCreatePost(body: string) {
    await createMutation.mutateAsync({ body, parentId: null });
    toast({ title: "Beitrag veröffentlicht", variant: "success" });
  }

  const threads = postsQuery.data?.threads ?? [];
  const profiles = postsQuery.data?.profiles ?? [];
  const norms = normsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="space-y-3">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          IBSO-FUNKVERKEHR · KURZMELDUNGEN
        </p>
        <h1 className="wrap-anywhere font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
          Feed
        </h1>
        <p className="text-base text-fg-dim">
          Kurze Textmeldungen bis 140 Zeichen, Antworten und ein eigener Reiter
          für automatische Systemmeldungen.
        </p>
      </section>

      <SegmentedControl
        ariaLabel="Feed-Ansicht wählen"
        options={FEED_TABS}
        value={activeTab}
        onValueChange={handleTabChange}
      />

      {activeTab === "menschen" ? (
        <div className="space-y-6">
          <Panel accent="orange" className="p-4 sm:p-6">
            <PanelHeader className="mb-3 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {currentProfile && (
                  <Avatar
                    src={currentProfile.photo}
                    alt={currentProfile.name}
                    size="sm"
                  />
                )}
                <PanelTitle>
                  {currentProfile
                    ? `Schreiben als ${currentProfile.name}`
                    : "Neuer Beitrag"}
                </PanelTitle>
              </div>
            </PanelHeader>

            <PostComposer
              action={
                currentProfile
                  ? { profiles, currentProfileId: currentProfile.id }
                  : undefined
              }
              label="Neuer Beitrag"
              focusRequest={focusRequest}
              placeholder="Was liegt im Werk an? @Name oder #1101 verlinken …"
              submitLabel="Veröffentlichen"
              hint="Nur Text, maximal 140 Zeichen · @Name verlinkt aufs Profil · #1101 auf die Norm."
              isPending={createMutation.isPending}
              onSubmit={handleCreatePost}
            />
          </Panel>

          {postsQuery.isPending && (
            <LoadingState
              label="Beiträge werden geladen …"
              detail="Aktuelle Diskussionen aus dem Werk werden abgerufen."
            />
          )}

          {postsQuery.isError && (
            <ErrorState
              title="Feed konnte nicht geladen werden"
              message={postsQuery.error.message}
              onRetry={() => void postsQuery.refetch()}
            />
          )}

          {postsQuery.isSuccess && threads.length === 0 && (
            <EmptyState
              title="Noch keine Beiträge"
              description="Schreib die erste Kurzmeldung für das Werk oder verweise mit #1101 auf eine Norm."
            />
          )}

          {postsQuery.isSuccess && threads.length > 0 && (
            <section aria-label="Beiträge" className="space-y-4">
              {threads.map((thread) => (
                <ThreadCard
                  key={thread.id}
                  thread={thread}
                  currentProfile={currentProfile}
                  profiles={profiles}
                  norms={norms}
                />
              ))}
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {activityQuery.isPending && (
            <LoadingState
              label="Automatische Meldungen werden geladen …"
              detail="Ereignisse aus dem IBSO-Kernprotokoll werden ausgelesen."
            />
          )}

          {activityQuery.isError && (
            <ErrorState
              title="Meldungen konnten nicht geladen werden"
              message={activityQuery.error.message}
              onRetry={() => void activityQuery.refetch()}
            />
          )}

          {activityQuery.isSuccess && (
            <ActivityList
              items={activityQuery.data.items}
              isAdmin={Boolean(currentProfile?.isAdmin)}
            />
          )}
        </div>
      )}
    </div>
  );
}
