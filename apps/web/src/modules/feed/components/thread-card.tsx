import type {
  FeedNormRef,
  FeedProfile,
  FeedThread,
  SessionProfile,
} from "@ibso/shared";
import { Card } from "../../../ui";
import { PostItem } from "./post-item";

export interface ThreadCardProps {
  thread: FeedThread;
  currentProfile: SessionProfile | null;
  profiles: readonly FeedProfile[];
  norms: readonly FeedNormRef[];
  onRootDeleted?: () => void;
  onReplyDeleted?: (deletedId: number) => void;
}

export function ThreadCard({
  thread,
  currentProfile,
  profiles,
  norms,
  onRootDeleted,
  onReplyDeleted,
}: ThreadCardProps) {
  return (
    <Card className="p-4 sm:p-6">
      <PostItem
        post={thread}
        currentProfile={currentProfile}
        profiles={profiles}
        norms={norms}
        onDeleted={() => onRootDeleted?.()}
      />

      {thread.replies.length > 0 && (
        <section
          aria-label={`${thread.replies.length} ${thread.replies.length === 1 ? "Antwort" : "Antworten"}`}
          className="mt-4 space-y-4 border-t border-line-soft pt-4"
        >
          <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
            {thread.replies.length}{" "}
            {thread.replies.length === 1 ? "Antwort" : "Antworten"}
          </p>

          <div className="space-y-4 border-l-[length:var(--border)] border-l-line pl-3 sm:pl-4">
            {thread.replies.map((reply) => (
              <div
                key={reply.id}
                className="border-b border-line-soft pb-4 last:border-b-0 last:pb-0"
              >
                <PostItem
                  post={reply}
                  currentProfile={currentProfile}
                  profiles={profiles}
                  norms={norms}
                  isReply
                  onDeleted={(deletedId) => onReplyDeleted?.(deletedId)}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </Card>
  );
}
