import {
  WERK_STATUSES,
  type Werk,
  type WerkListQuery,
  type WerkStatus,
  werkStatusSchema,
} from "@ibso/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useCreateIntent } from "../../core/create-intent";
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tile,
  TileMeta,
  TileTitle,
  Toggle,
} from "../../ui";
import { useWerkeQuery } from "./api";
import {
  CAPACITY_FILTERS,
  CAPACITY_SORTS,
  type CapacityControls,
  CapacityView,
  DEFAULT_CAPACITY_SORT,
} from "./capacity-view";
import {
  formatStamp,
  WERK_STATUS_LABELS,
  WerkImage,
  WerkStatusBadge,
} from "./status";
import { WerkFormDialog } from "./werk-form";

type View = "kacheln" | "tabelle" | "kapazitaet";
const ALL = "__alle";

function WerkTiles({ items }: { items: readonly Werk[] }) {
  return (
    <ul
      className="grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Werke als Kacheln"
    >
      {items.map((werk) => (
        <li key={werk.id} className="min-w-0">
          <Tile asChild accent={werk.archivedAt ? "neutral" : "orange"}>
            <Link to={`/werke/${werk.id}`} className="flex flex-col gap-3">
              <WerkImage name={werk.name} imageUrl={werk.imageUrl} />
              <TileTitle>{werk.name}</TileTitle>
              <div className="flex flex-wrap items-center gap-2">
                <WerkStatusBadge status={werk.status} />
                {werk.archivedAt && <TileMeta>archiviert</TileMeta>}
              </div>
            </Link>
          </Tile>
        </li>
      ))}
    </ul>
  );
}

function WerkTable({ items }: { items: readonly Werk[] }) {
  return (
    <div className="overflow-x-auto border-[length:var(--border)] border-line">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <caption className="sr-only">Werke als Tabelle</caption>
        <thead className="bg-surface-2 font-mono text-[11px] uppercase tracking-[0.1em] text-fg-dim">
          <tr>
            <th scope="col" className="px-3 py-2.5">
              Name
            </th>
            <th scope="col" className="px-3 py-2.5">
              Status
            </th>
            <th scope="col" className="px-3 py-2.5">
              Verantwortlicher
            </th>
            <th scope="col" className="px-3 py-2.5">
              Zuletzt geändert
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((werk) => (
            <tr key={werk.id} className="border-t border-line hover:bg-hover">
              <th scope="row" className="px-3 py-2.5 font-bold">
                <Link
                  to={`/werke/${werk.id}`}
                  className="text-link hover:underline"
                >
                  {werk.name}
                </Link>
                {werk.archivedAt && (
                  <span className="ml-2 font-mono text-xs text-fg-faint">
                    archiviert
                  </span>
                )}
              </th>
              <td className="px-3 py-2.5">
                <WerkStatusBadge status={werk.status} />
              </td>
              <td className="px-3 py-2.5">{werk.responsible?.name ?? "–"}</td>
              <td className="px-3 py-2.5 font-mono text-xs">
                {formatStamp(werk.updatedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function WerkeListPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  useCreateIntent(() => setCreating(true));

  const ansicht = params.get("ansicht");
  const view: View =
    ansicht === "tabelle" || ansicht === "kapazitaet" ? ansicht : "kacheln";
  const q = params.get("q") ?? "";
  const parsedStatus = werkStatusSchema.safeParse(params.get("status"));
  const status: WerkStatus | undefined = parsedStatus.success
    ? parsedStatus.data
    : undefined;
  const showArchived = params.get("archiv") === "1";

  const query: WerkListQuery = {
    ...(q.trim() ? { q: q.trim() } : {}),
    ...(status ? { status } : {}),
    ...(showArchived ? { archived: "include" as const } : {}),
  };
  const werke = useWerkeQuery(query);

  const sortParam = params.get("sortierung");
  const filterParam = params.get("filter");
  const capacityControls: CapacityControls = {
    q: params.get("produkt") ?? "",
    sort:
      CAPACITY_SORTS.find((value) => value === sortParam) ??
      DEFAULT_CAPACITY_SORT,
    filter: CAPACITY_FILTERS.find((value) => value === filterParam) ?? "alle",
  };

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  }

  const filtered = Boolean(q.trim() || status || showArchived);
  const items = werke.data ?? [];

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Konstruktion
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
            Werksregister
          </h1>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" strokeWidth={2.25} />
            Werk eintragen
          </Button>
        </div>
        <p className="max-w-prose text-sm text-fg-dim">
          Amtliches Verzeichnis sämtlicher Produktionsgebäude der Gruppe.
          Gelöscht wird nicht, nur archiviert.
        </p>
      </div>

      <SegmentedControl
        ariaLabel="Ansicht wählen"
        value={view}
        onValueChange={(value) =>
          update({ ansicht: value === "kacheln" ? null : value })
        }
        options={[
          { value: "kacheln", label: "Kacheln" },
          { value: "tabelle", label: "Tabelle" },
          { value: "kapazitaet", label: "Kapazität" },
        ]}
        className="md:max-w-xl"
      />

      {view === "kapazitaet" ? (
        <CapacityView
          controls={capacityControls}
          includePlanned={params.get("geplant") === "1"}
          onControls={(patch) =>
            update({
              ...(patch.q !== undefined ? { produkt: patch.q } : {}),
              ...(patch.sort !== undefined
                ? {
                    sortierung:
                      patch.sort === DEFAULT_CAPACITY_SORT ? null : patch.sort,
                  }
                : {}),
              ...(patch.filter !== undefined
                ? { filter: patch.filter === "alle" ? null : patch.filter }
                : {}),
            })
          }
          onIncludePlanned={(value) => update({ geplant: value ? "1" : null })}
        />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2 md:items-end">
            <Input
              type="search"
              aria-label="Werke nach Name durchsuchen"
              placeholder="Nach Name suchen …"
              value={q}
              onChange={(event) => update({ q: event.target.value })}
            />
            <Select
              value={status ?? ALL}
              onValueChange={(value) =>
                update({ status: value === ALL ? null : value })
              }
            >
              <SelectTrigger aria-label="Nach Status filtern">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Alle Status</SelectItem>
                {WERK_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {WERK_STATUS_LABELS[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Toggle
            pressed={showArchived}
            onPressedChange={(pressed) =>
              update({ archiv: pressed ? "1" : null })
            }
            label="Archivierte Werke anzeigen"
            onLabel="An"
            offLabel="Aus"
            className="w-full sm:w-auto"
          />

          {werke.isPending ? (
            <LoadingState label="Werksregister wird geladen …" />
          ) : werke.isError ? (
            <ErrorState
              message={werke.error.message}
              onRetry={() => werke.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              title={
                filtered ? "Keine Treffer" : "Noch keine Werke eingetragen"
              }
              description={
                filtered
                  ? "Für diese Auswahl liegt kein Eintrag vor."
                  : "Das Register ist leer. Das ändert sich mit dem ersten Eintrag."
              }
            />
          ) : view === "tabelle" ? (
            <WerkTable items={items} />
          ) : (
            <WerkTiles items={items} />
          )}
        </>
      )}

      <WerkFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(werk) => navigate(`/werke/${werk.id}`)}
      />
    </div>
  );
}
