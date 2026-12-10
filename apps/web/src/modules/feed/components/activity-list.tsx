import type { FeedActivityCategory, FeedActivityItem } from "@ibso/shared";
import { ArrowRight, MoreVertical, Radio, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import {
  Avatar,
  Badge,
  type BadgeVariant,
  Button,
  Card,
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
  EmptyState,
  Panel,
  PanelHeader,
  PanelTitle,
  useToast,
} from "../../../ui";
import { useDeleteFeedActivityMutation } from "../api";
import { formatFeedTimestamp } from "../utils";

function categoryBadgeVariant(category: FeedActivityCategory): BadgeVariant {
  switch (category) {
    case "norm":
      return "accent";
    case "series":
      return "valid";
    case "group":
      return "neutral";
    case "profile":
      return "draft";
    case "werk":
      return "valid";
  }
}

function formatDeletePreview(item: FeedActivityItem): string {
  const actorName = item.actor?.name ?? "IBSO-System";
  const text = `${actorName} ${item.summary}`;
  return text.length > 90 ? `${text.slice(0, 89)}…` : text;
}

export interface ActivityListProps {
  items: readonly FeedActivityItem[];
  isAdmin?: boolean;
}

export function ActivityList({ items, isAdmin = false }: ActivityListProps) {
  const { toast } = useToast();
  const deleteMutation = useDeleteFeedActivityMutation();
  const [deleteTarget, setDeleteTarget] = useState<FeedActivityItem | null>(
    null,
  );

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
      toast({ title: "Meldung gelöscht", variant: "success" });
    } catch (error) {
      toast({
        title: "Löschen fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }
  return (
    <section aria-label="Automatische Meldungen" className="space-y-4">
      <Panel accent="blue" className="p-4 sm:p-5">
        <PanelHeader className="mb-2 pb-2">
          <div className="flex items-center gap-2">
            <Radio
              className="h-4 w-4 shrink-0 text-link"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            <PanelTitle>Automatische Meldungen</PanelTitle>
          </div>
          <Badge variant="valid">Ereignisprotokoll</Badge>
        </PanelHeader>
        <p className="text-sm text-fg-dim">
          Systemmeldungen aus dem zentralen IBSO-Protokoll (neue oder geänderte
          Normen, Reihen, Hauptgruppen und Personalakten). Getrennt vom
          Menschen-Feed.
        </p>
      </Panel>

      {items.length === 0 ? (
        <EmptyState
          title="Noch keine automatischen Meldungen"
          description="Sobald Normen, Reihen oder Akten im System geändert werden, erscheinen die Ereignisse hier."
        />
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={categoryBadgeVariant(item.category)}>
                        {item.categoryLabel}
                      </Badge>
                      <time
                        dateTime={item.createdAt}
                        className="font-mono text-xs text-fg-faint"
                      >
                        {formatFeedTimestamp(item.createdAt)}
                      </time>
                    </div>

                    <p className="wrap-anywhere text-sm leading-relaxed text-fg sm:text-base">
                      {item.actor ? (
                        <Link
                          to={`/profil/${encodeURIComponent(item.actor.slug)}`}
                          className="mr-1.5 inline-flex items-center gap-1.5 align-middle font-bold text-fg no-underline hover:text-link hover:underline"
                        >
                          <Avatar
                            src={item.actor.photo}
                            alt={item.actor.name}
                            size="xs"
                          />
                          <span>{item.actor.name}</span>
                        </Link>
                      ) : (
                        <span className="mr-1.5 font-mono text-xs font-bold uppercase text-fg-dim">
                          IBSO-System
                        </span>
                      )}
                      <span>{item.summary}</span>
                    </p>
                  </div>

                  {(item.targetPath && item.targetLabel) || isAdmin ? (
                    <div className="flex shrink-0 items-center gap-1">
                      {item.targetPath && item.targetLabel && (
                        <Button variant="ghost" size="sm" asChild>
                          <Link to={item.targetPath}>
                            <span>{item.targetLabel}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              strokeWidth={2.25}
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                      )}
                      {isAdmin && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Meldungsmenü"
                            >
                              <MoreVertical
                                className="h-4 w-4"
                                strokeWidth={2.25}
                                aria-hidden="true"
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="min-w-44">
                            <DropdownMenuItem
                              onSelect={() => setDeleteTarget(item)}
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
                    </div>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-danger">
              Löschen bestätigen
            </p>
            <DialogTitle>Meldung löschen?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {deleteTarget
                ? `„${formatDeletePreview(deleteTarget)}“ endgültig aus dem Ereignisprotokoll entfernen?`
                : "Diese automatische Meldung endgültig aus dem Ereignisprotokoll entfernen?"}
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
    </section>
  );
}
