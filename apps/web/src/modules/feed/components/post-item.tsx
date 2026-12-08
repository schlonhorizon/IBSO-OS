import type {
  FeedNormRef,
  FeedPost,
  FeedProfile,
  FeedReactionType,
  SessionProfile,
} from "@ibso/shared";
import {
  CornerDownRight,
  MessageSquare,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { FeedAction } from "../../../core/feed-action";
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  useToast,
} from "../../../ui";
import {
  useCreateFeedPostMutation,
  useDeleteFeedPostMutation,
  useToggleFeedReactionMutation,
  useUpdateFeedPostMutation,
} from "../api";
import { formatFeedTimestamp } from "../utils";
import { PostComposer } from "./post-composer";
import { ReactionBar } from "./reaction-bar";
import { PostRichText } from "./rich-text";

export interface PostItemProps {
  post: FeedPost;
  currentProfile: SessionProfile | null;
  profiles: readonly FeedProfile[];
  norms: readonly FeedNormRef[];
  isReply?: boolean;
  onDeleted?: (deletedId: number) => void;
}

export function PostItem({
  post,
  currentProfile,
  profiles,
  norms,
  isReply = false,
  onDeleted,
}: PostItemProps) {
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [isReplying, setIsReplying] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pendingReaction, setPendingReaction] =
    useState<FeedReactionType | null>(null);

  const createMutation = useCreateFeedPostMutation();
  const updateMutation = useUpdateFeedPostMutation();
  const deleteMutation = useDeleteFeedPostMutation();
  const reactionMutation = useToggleFeedReactionMutation();

  const canManage = Boolean(
    currentProfile &&
      (currentProfile.id === post.author.id || currentProfile.isAdmin),
  );

  async function handleUpdate(body: string) {
    await updateMutation.mutateAsync({ id: post.id, input: { body } });
    setIsEditing(false);
    toast({ title: "Beitrag aktualisiert", variant: "success" });
  }

  async function handleReply(body: string) {
    await createMutation.mutateAsync({ body, parentId: post.id });
    setIsReplying(false);
    toast({ title: "Antwort veröffentlicht", variant: "success" });
  }

  async function handleDelete() {
    try {
      await deleteMutation.mutateAsync(post.id);
      setDeleteOpen(false);
      toast({ title: "Beitrag gelöscht", variant: "success" });
      onDeleted?.(post.id);
    } catch (error) {
      toast({
        title: "Löschen fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  async function handleToggleReaction(type: FeedReactionType) {
    setPendingReaction(type);
    try {
      await reactionMutation.mutateAsync({ id: post.id, type });
    } catch (error) {
      toast({
        title: "Reaktion fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    } finally {
      setPendingReaction(null);
    }
  }

  return (
    <article
      data-post-id={post.id}
      className="min-w-0 space-y-3"
      aria-label={`Beitrag von ${post.author.name}`}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Link
            to={`/profil/${encodeURIComponent(post.author.slug)}`}
            className="inline-flex min-w-0 items-center gap-2 font-bold text-fg no-underline hover:text-link hover:underline"
          >
            <Avatar
              src={post.author.photo}
              alt={post.author.name}
              size={isReply ? "xs" : "sm"}
            />
            <span className="wrap-anywhere">{post.author.name}</span>
          </Link>

          {post.author.isAdmin && <Badge variant="accent">Admin</Badge>}

          <Link
            to={`/feed/${post.id}`}
            className="font-mono text-xs text-fg-faint hover:text-link hover:underline"
            title="Diskussionsfaden öffnen"
          >
            <time dateTime={post.createdAt}>
              {formatFeedTimestamp(post.createdAt)}
            </time>
          </Link>

          {post.editedAt && (
            <Badge
              variant="draft"
              title={`Bearbeitet am ${formatFeedTimestamp(post.editedAt)}`}
            >
              bearbeitet
            </Badge>
          )}
        </div>

        {canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Beitragsmenü"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center border-[length:var(--border-mid)] border-transparent bg-transparent text-fg-faint fx-transition-fast hover:border-line hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link data-[state=open]:border-line data-[state=open]:text-fg"
              >
                <MoreVertical
                  className="h-4 w-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuItem
                onSelect={() => {
                  setIsReplying(false);
                  setIsEditing(true);
                }}
              >
                <Pencil
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <span>Bearbeiten</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setDeleteOpen(true)}
                className="text-danger data-[highlighted]:text-danger"
              >
                <Trash2
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                <span>Löschen</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      {post.replyToAuthor && (
        <p className="flex items-center gap-1.5 font-mono text-xs text-fg-faint">
          <CornerDownRight
            className="h-3.5 w-3.5 shrink-0"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <span>
            Antwort an{" "}
            <Link
              to={`/profil/${encodeURIComponent(post.replyToAuthor.slug)}`}
              className="font-semibold text-link hover:underline"
            >
              @{post.replyToAuthor.name}
            </Link>
          </span>
        </p>
      )}

      {isEditing ? (
        <PostComposer
          label="Beitrag bearbeiten"
          placeholder="Beitrag bearbeiten …"
          submitLabel="Speichern"
          initialValue={post.body}
          isPending={updateMutation.isPending}
          onSubmit={handleUpdate}
          onCancel={() => setIsEditing(false)}
          autoFocus
          compact
        />
      ) : (
        <PostRichText
          text={post.body}
          mentions={post.mentions}
          profiles={profiles}
          norms={norms}
        />
      )}

      {post.notice && (
        <p
          className={
            post.notice.kind === "error"
              ? "wrap-anywhere border-l-4 border-danger bg-surface p-2 text-sm font-bold text-fg"
              : "wrap-anywhere border-l-4 border-success bg-surface p-2 text-sm font-bold text-fg"
          }
        >
          {post.notice.kind === "error"
            ? "Überweisung fehlgeschlagen"
            : "Überweisung bestätigt"}{" "}
          · {post.notice.message}
        </p>
      )}

      {!isEditing && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <ReactionBar
            reactions={post.reactions}
            pendingType={pendingReaction}
            onToggle={(type) => void handleToggleReaction(type)}
          />

          <Button
            variant="ghost"
            size="sm"
            aria-expanded={isReplying}
            onClick={() => {
              setReplyDraft("");
              setIsReplying((prev) => !prev);
            }}
          >
            <MessageSquare
              className="h-3.5 w-3.5"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            Antworten
          </Button>
          {currentProfile && !isReplying && (
            <FeedAction
              profiles={profiles}
              currentProfileId={currentProfile.id}
              preferredSlug={post.author.slug}
              onDraft={(body) => {
                setReplyDraft(body);
                setIsReplying(true);
              }}
            />
          )}
        </div>
      )}

      {isReplying && (
        <div className="border-l-[length:var(--border)] border-l-orange bg-bg p-3 sm:p-4">
          <PostComposer
            initialValue={replyDraft}
            action={
              currentProfile
                ? {
                    profiles,
                    currentProfileId: currentProfile.id,
                    preferredSlug: post.author.slug,
                  }
                : undefined
            }
            label={`Antwort an ${post.author.name}`}
            placeholder={`Antwort an @${post.author.slug} schreiben …`}
            submitLabel="Antwort senden"
            isPending={createMutation.isPending}
            onSubmit={handleReply}
            onCancel={() => setIsReplying(false)}
            autoFocus
            compact
          />
        </div>
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-danger">
              Löschen bestätigen
            </p>
            <DialogTitle>Beitrag löschen?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              Diesen Beitrag von {post.author.name} endgültig löschen?
              Zugehörige Antworten und Reaktionen werden ebenfalls entfernt.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={deleteMutation.isPending}>
                Abbrechen
              </Button>
            </DialogClose>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => void handleDelete()}
            >
              <Trash2
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Endgültig löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
