import { Archive, ArchiveRestore, ArrowLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  useToast,
} from "../../ui";
import { useArchiveMutation, useWerkQuery } from "./api";
import { formatStamp, WerkImage, WerkStatusBadge } from "./status";
import { WerkFormDialog } from "./werk-form";

function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>{title}</PanelTitle>
      </PanelHeader>
      <p className="border-[length:var(--border)] border-dashed border-line p-4 font-mono text-sm text-fg-faint">
        {text}
      </p>
    </Panel>
  );
}

export function WerkDetailPage() {
  const { id } = useParams();
  const werkId = /^\d+$/.test(id ?? "") ? Number(id) : 0;
  const werk = useWerkQuery(werkId);
  const archive = useArchiveMutation();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);

  const back = (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/werke">
        <ArrowLeft className="h-4 w-4" strokeWidth={2.25} />
        Zum Werksregister
      </Link>
    </Button>
  );

  if (werk.isPending && werkId > 0) {
    return <LoadingState label="Werk wird geladen …" />;
  }
  if (werkId === 0 || werk.isError || !werk.data) {
    return (
      <div className="space-y-4">
        {back}
        {werkId === 0 ? (
          <EmptyState
            title="Werk nicht gefunden"
            description="Unter dieser Nummer ist nichts eingetragen."
          />
        ) : (
          <ErrorState
            message={werk.error?.message ?? "Werk nicht gefunden."}
            onRetry={() => werk.refetch()}
          />
        )}
      </div>
    );
  }

  const data = werk.data;
  const archived = data.archivedAt !== null;

  function toggleArchive() {
    archive.mutate(
      { id: data.id, archive: !archived },
      {
        onSuccess: () =>
          toast({
            title: archived ? "Werk wiederhergestellt" : "Werk archiviert",
            description: data.name,
            variant: "success",
          }),
        onError: (error) =>
          toast({
            title: "Aktion fehlgeschlagen",
            description: error.message,
            variant: "danger",
          }),
      },
    );
  }

  return (
    <div className="space-y-6">
      {back}
      <div className="space-y-2">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Werk Nr. {data.id}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="min-w-0 wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
            {data.name}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" strokeWidth={2.25} />
              Bearbeiten
            </Button>
            <Button
              variant="ghost"
              onClick={toggleArchive}
              disabled={archive.isPending}
            >
              {archived ? (
                <ArchiveRestore className="h-4 w-4" strokeWidth={2.25} />
              ) : (
                <Archive className="h-4 w-4" strokeWidth={2.25} />
              )}
              {archived ? "Wiederherstellen" : "Archivieren"}
            </Button>
          </div>
        </div>
        {archived && (
          <p role="status" className="font-mono text-sm font-bold text-fg-dim">
            Archiviert am {formatStamp(data.archivedAt ?? "")}. Das Werk ist in
            der Übersicht ausgeblendet.
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <WerkImage name={data.name} imageUrl={data.imageUrl} />
        <Panel>
          <PanelHeader>
            <PanelTitle>Stammdaten</PanelTitle>
          </PanelHeader>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
            <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
              Status
            </dt>
            <dd>
              <WerkStatusBadge status={data.status} />
            </dd>
            <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
              Verantwortlich
            </dt>
            <dd>{data.responsible?.name ?? "Nicht benannt"}</dd>
            <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
              Eingetragen
            </dt>
            <dd>
              {formatStamp(data.createdAt)}
              {data.createdBy ? ` von ${data.createdBy.name}` : ""}
            </dd>
            <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
              Geändert
            </dt>
            <dd>{formatStamp(data.updatedAt)}</dd>
          </dl>
        </Panel>
      </div>

      <Panel>
        <PanelHeader>
          <PanelTitle>Beschreibung</PanelTitle>
        </PanelHeader>
        <p className="whitespace-pre-wrap wrap-anywhere text-base">
          {data.description || "Keine Beschreibung hinterlegt."}
        </p>
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        <Placeholder
          title="Rezept"
          text="Vermerk: Dieser Bereich wird in einer späteren Ausbaustufe geführt."
        />
        <Placeholder
          title="Lieferungen"
          text="Vermerk: Dieser Bereich wird in einer späteren Ausbaustufe geführt."
        />
      </div>

      <WerkFormDialog open={editing} onOpenChange={setEditing} werk={data} />
    </div>
  );
}
