import type { AuthorProfile, Norm, SessionProfile } from "@ibso/shared";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { sessionQueryKey } from "../../../core/auth/gate";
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
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  Panel,
  Textarea,
  useToast,
} from "../../../ui";
import {
  useAuthorsQuery,
  useDeleteNormMutation,
  useNormQuery,
  useSeriesQuery,
  useUpdateNormMutation,
} from "../api";
import {
  AuthorSelect,
  type AuthorSelection,
} from "../components/author-select";
import {
  copyToClipboard,
  formatAuthorName,
  formatDateDe,
  parseTags,
  resolveDefaultAuthorId,
} from "../utils";

function AuthorReference({
  profile,
  fallbackName,
}: {
  profile: AuthorProfile | null;
  fallbackName: string;
}) {
  if (!profile) {
    return <span>{formatAuthorName(null, fallbackName)}</span>;
  }
  return (
    <Link
      to={`/verzeichnis?autor=${encodeURIComponent(profile.slug)}`}
      className="inline-flex items-center gap-2 font-bold text-link hover:underline"
    >
      <Avatar src={profile.photo} alt={profile.name} size="xs" />
      <span>{profile.name}</span>
    </Link>
  );
}

interface EditNormFormProps {
  norm: Norm;
  authors: readonly AuthorProfile[];
  authorsLoaded: boolean;
  currentProfileId: number | null;
  onCancel: () => void;
  onSaved: () => void;
}

function EditNormForm({
  norm,
  authors,
  authorsLoaded,
  currentProfileId,
  onCancel,
  onSaved,
}: EditNormFormProps) {
  const [title, setTitle] = useState(norm.title);
  const [blueprintName, setBlueprintName] = useState(norm.blueprintName);
  const [description, setDescription] = useState(norm.description);
  const [tags, setTags] = useState(norm.tags);
  const [creator, setCreator] = useState<AuthorSelection>({
    profileId: norm.createdById,
    legacyName: norm.createdByName,
  });
  const [editor, setEditor] = useState<AuthorSelection>(() => ({
    profileId: authorsLoaded
      ? resolveDefaultAuthorId(currentProfileId, null, authors)
      : null,
    legacyName: "",
  }));
  const [editorInitialized, setEditorInitialized] = useState(
    () => authorsLoaded,
  );

  useEffect(() => {
    if (editorInitialized || !authorsLoaded) {
      return;
    }
    setEditor({
      profileId: resolveDefaultAuthorId(currentProfileId, null, authors),
      legacyName: "",
    });
    setEditorInitialized(true);
  }, [editorInitialized, authorsLoaded, currentProfileId, authors]);

  const updateMutation = useUpdateNormMutation();
  const { toast } = useToast();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      await updateMutation.mutateAsync({
        id: norm.id,
        input: {
          title,
          blueprintName,
          description,
          tags,
          createdById: creator.profileId,
          createdByName: creator.legacyName,
          updatedById: editor.profileId,
          updatedByName: editor.legacyName,
        },
      });
      toast({ title: "Gespeichert", variant: "success" });
      onSaved();
    } catch (error) {
      toast({
        title: "Speichern fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.5} />
          Abbrechen
        </Button>
        <h1 className="font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
          {norm.ibsoId} bearbeiten
        </h1>
      </div>

      <Panel>
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-5"
        >
          <Field label="Titel" htmlFor="edit-title" required>
            <Input
              id="edit-title"
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </Field>

          <Field label="Bauplanname im Spiel" htmlFor="edit-bp">
            <Input
              id="edit-bp"
              mono
              maxLength={200}
              value={blueprintName}
              onChange={(event) => setBlueprintName(event.target.value)}
            />
          </Field>

          <Field label="Beschreibung" htmlFor="edit-desc">
            <Textarea
              id="edit-desc"
              maxLength={5000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Autor der Norm" htmlFor="edit-creator">
              <AuthorSelect
                id="edit-creator"
                authors={authors}
                value={creator}
                onChange={setCreator}
              />
            </Field>

            <Field label="Geändert von (optional)" htmlFor="edit-editor">
              <AuthorSelect
                id="edit-editor"
                authors={authors}
                value={editor}
                onChange={setEditor}
              />
            </Field>
          </div>

          <Field label="Tags" htmlFor="edit-tags">
            <Input
              id="edit-tags"
              maxLength={300}
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="Komma-getrennt, z. B. Fundament, Mk2, Zug"
            />
          </Field>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              type="submit"
              variant="primary"
              disabled={updateMutation.isPending}
            >
              Speichern
            </Button>
            <Button variant="ghost" onClick={onCancel}>
              Abbrechen
            </Button>
          </div>
        </form>
      </Panel>
    </div>
  );
}

export function DetailPage() {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const normId = rawId && /^\d+$/.test(rawId) ? Number.parseInt(rawId, 10) : 0;

  const normQuery = useNormQuery(normId);
  const seriesQuery = useSeriesQuery();
  const authorsQuery = useAuthorsQuery();
  const deleteMutation = useDeleteNormMutation();

  const [isEditing, setIsEditing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const queryClient = useQueryClient();
  const sessionProfile = queryClient.getQueryData<SessionProfile | null>(
    sessionQueryKey,
  );
  const authors = authorsQuery.data?.authors ?? [];
  const currentProfileId =
    authorsQuery.data?.currentProfileId ?? sessionProfile?.id ?? null;

  async function handleCopy(text: string) {
    const ok = await copyToClipboard(text);
    toast(
      ok
        ? { title: `„${text}“ kopiert`, variant: "success" }
        : { title: "Kopieren nicht möglich", variant: "danger" },
    );
  }

  async function handleDelete(norm: Norm) {
    try {
      await deleteMutation.mutateAsync(norm.id);
      toast({ title: `${norm.ibsoId} gelöscht`, variant: "success" });
      setDeleteDialogOpen(false);
      navigate(`/verzeichnis?reihe=${norm.seriesCode}`);
    } catch (error) {
      toast({
        title: "Löschen fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  if (normId <= 0) {
    return (
      <EmptyState
        title="Norm nicht gefunden"
        description="Die angegebene Norm-ID ist ungültig."
        action={
          <Button variant="primary" asChild>
            <Link to="/verzeichnis">Zum Verzeichnis</Link>
          </Button>
        }
      />
    );
  }

  if (normQuery.isPending) {
    return (
      <LoadingState
        label="Norm wird geladen …"
        detail="Stammdaten und Bauplanangaben werden abgerufen."
      />
    );
  }

  if (normQuery.isError) {
    const message = normQuery.error.message;
    if (message.toLowerCase().includes("nicht gefunden")) {
      return (
        <EmptyState
          title="Norm nicht gefunden"
          description="Diese Norm existiert nicht oder wurde gelöscht."
          action={
            <Button variant="primary" asChild>
              <Link to="/verzeichnis">Zum Verzeichnis</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title="Verbindung gestört"
        message={message}
        onRetry={() => void normQuery.refetch()}
      />
    );
  }

  const norm = normQuery.data;
  const seriesInfo = seriesQuery.data?.find(
    (item) => item.code === norm.seriesCode,
  );
  const tags = parseTags(norm.tags);

  if (isEditing) {
    return (
      <EditNormForm
        norm={norm}
        authors={authors}
        authorsLoaded={authorsQuery.isSuccess}
        currentProfileId={currentProfileId}
        onCancel={() => setIsEditing(false)}
        onSaved={() => setIsEditing(false)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
        <Link
          to={`/verzeichnis?reihe=${norm.seriesCode}`}
          className="inline-flex max-w-full items-center gap-1.5 wrap-anywhere text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
          <span>
            IBSO {norm.seriesCode}
            {seriesInfo ? ` · ${seriesInfo.title}` : ""}
          </span>
        </Link>
      </p>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-lg font-bold text-accent fx-text-glow">
              {norm.ibsoId}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleCopy(norm.ibsoId)}
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={2.25} />
              Kopieren
            </Button>
          </div>

          <h1 className="wrap-anywhere font-wider text-3xl font-black uppercase leading-[0.98] tracking-[-0.02em] text-fg sm:text-5xl">
            {norm.title}
          </h1>

          <div>
            <Badge variant="valid">Gültig</Badge>
          </div>

          <div className="border-l-[length:var(--border)] border-l-orange py-1 pl-5 text-base leading-relaxed whitespace-pre-wrap text-fg">
            {norm.description ? (
              norm.description
            ) : (
              <span className="text-fg-faint">Keine Beschreibung.</span>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="default" onClick={() => setIsEditing(true)}>
              <Pencil className="h-4 w-4" strokeWidth={2.25} />
              Bearbeiten
            </Button>
            <Button variant="ghost" asChild>
              <Link to={`/neu?teil_von=${norm.number}`}>
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                Teil anlegen
              </Link>
            </Button>
            <Button variant="danger" onClick={() => setDeleteDialogOpen(true)}>
              <Trash2 className="h-4 w-4" strokeWidth={2.25} />
              Löschen
            </Button>
          </div>
        </article>

        <Panel className="p-0">
          <dl className="divide-y divide-line-soft">
            <div className="space-y-1.5 px-4 py-3.5">
              <dt className="font-wide text-[10px] font-extrabold uppercase tracking-[0.12em] text-fg-faint">
                Bauplanname im Spiel
              </dt>
              <dd className="flex flex-wrap items-center justify-between gap-2 font-mono text-sm font-semibold wrap-anywhere text-fg">
                <span>{norm.blueprintName || "–"}</span>
                {norm.blueprintName && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleCopy(norm.blueprintName)}
                  >
                    <Copy className="h-3.5 w-3.5" strokeWidth={2.25} />
                    Kopieren
                  </Button>
                )}
              </dd>
            </div>

            <div className="space-y-1.5 px-4 py-3.5">
              <dt className="font-wide text-[10px] font-extrabold uppercase tracking-[0.12em] text-fg-faint">
                Tags
              </dt>
              <dd>
                {tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="neutral"
                        className="border-link bg-transparent font-mono text-link"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-fg-faint">–</span>
                )}
              </dd>
            </div>

            <div className="space-y-1.5 px-4 py-3.5">
              <dt className="font-wide text-[10px] font-extrabold uppercase tracking-[0.12em] text-fg-faint">
                Angelegt
              </dt>
              <dd className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                <AuthorReference
                  profile={norm.createdBy}
                  fallbackName={norm.createdByName}
                />
                <span className="text-fg-faint">·</span>
                <span className="font-mono text-xs text-fg-dim">
                  {formatDateDe(norm.createdAt)}
                </span>
              </dd>
            </div>

            <div className="space-y-1.5 px-4 py-3.5">
              <dt className="font-wide text-[10px] font-extrabold uppercase tracking-[0.12em] text-fg-faint">
                Zuletzt geändert
              </dt>
              <dd className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
                <AuthorReference
                  profile={norm.updatedBy}
                  fallbackName={norm.updatedByName}
                />
                <span className="text-fg-faint">·</span>
                <span className="font-mono text-xs text-fg-dim">
                  {formatDateDe(norm.updatedAt)}
                </span>
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-danger">
              Löschen bestätigen
            </p>
            <DialogTitle>{norm.ibsoId} löschen?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              „{norm.title}“ wirklich löschen? Die Nummer wird danach wieder
              frei.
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
              onClick={() => void handleDelete(norm)}
            >
              <Trash2 className="h-4 w-4" strokeWidth={2.25} />
              Endgültig löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
