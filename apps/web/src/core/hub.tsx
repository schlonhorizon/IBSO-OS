import type { SessionProfile } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import {
  type ComponentType,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router";
import { modules as registeredModules, type WebModule } from "../modules";
import {
  cn,
  EmptyState,
  ErrorState,
  LoadingState,
  Tile,
  TileMeta,
  TileTitle,
} from "../ui";
import { fetchSession } from "./api";
import { sessionQueryKey } from "./auth/gate";
import { buildCreateEntries, createMenuTriggerClass } from "./create-menu";
import { ErrorBoundary } from "./error-boundary";
import { greetingFor } from "./greeting";
import { buildNavEntries } from "./shell";

/** Standardposition eines Widgets, das keine `widgetOrder` angibt. */
export const DEFAULT_WIDGET_ORDER = 100;

export interface HubTileData {
  moduleId: string;
  title: string;
  icon: WebModule["icon"];
  to: string;
  metric?: ComponentType;
}

export interface HubWidgetData {
  moduleId: string;
  title: string;
  widget: ComponentType;
  wide: boolean;
  /** Schmale Seitenspalte neben den App-Kacheln (ab `lg`). */
  side: boolean;
}

/**
 * Eine Kachel je Modul mit Navigationseintrag, in der Reihenfolge der
 * Navigation, sowie je Modul mit `hub.tile`. Der Link zeigt auf den ersten Navigationspunkt des Moduls.
 */
export function buildHubTiles(modules: readonly WebModule[]): HubTileData[] {
  const byId = new Map(modules.map((module) => [module.id, module]));
  const seen = new Set<string>();
  const tiles: HubTileData[] = [];
  const targets: Array<{ moduleId?: string; to: string }> = [];
  // Gruppen (Dropdowns) tragen die Modul-Id nur an den Untereinträgen.
  for (const entry of buildNavEntries(modules)) {
    if (entry.items && entry.items.length > 0) {
      for (const sub of entry.items) {
        targets.push({ moduleId: sub.moduleId ?? entry.moduleId, to: sub.to });
      }
    } else if (entry.to) {
      targets.push({ moduleId: entry.moduleId, to: entry.to });
    }
  }
  for (const target of targets) {
    const module = target.moduleId ? byId.get(target.moduleId) : undefined;
    if (!module || seen.has(module.id)) {
      continue;
    }
    seen.add(module.id);
    tiles.push({
      moduleId: module.id,
      title: module.title,
      icon: module.icon,
      to: target.to,
      metric: module.hub?.tileMetric,
    });
  }
  // Module ohne Navigationseintrag melden ihre Kachel über `hub.tile` an und
  // werden nach `order` zwischen die Navigations-Kacheln einsortiert.
  const orderOf = new Map(
    modules.map((module) => [module.id, navOrderOf(module)]),
  );
  for (const module of modules) {
    const tile = module.hub?.tile;
    if (!tile || seen.has(module.id)) {
      continue;
    }
    seen.add(module.id);
    const entry: HubTileData = {
      moduleId: module.id,
      title: module.title,
      icon: module.icon,
      to: tile.to,
      metric: module.hub?.tileMetric,
    };
    const at = tiles.findIndex(
      (existing) => (orderOf.get(existing.moduleId) ?? 0) > tile.order,
    );
    tiles.splice(at === -1 ? tiles.length : at, 0, entry);
    orderOf.set(module.id, tile.order);
    orderOf.set(module.id, tile.order);
  }
  return tiles;
}

/** Kleinste Navigationsposition eines Moduls (für das Einsortieren von `hub.tile`). */
function navOrderOf(module: WebModule): number {
  const orders = [
    module.nav?.order,
    module.menu?.order,
    ...(module.menuItems ?? []).map((item) => item.order),
  ].filter((order): order is number => order !== undefined);
  return orders.length > 0 ? Math.min(...orders) : Number.POSITIVE_INFINITY;
}

/** Widgets der Module, aufsteigend nach `widgetOrder` (bei Gleichstand Modulreihenfolge). */
export function buildHubWidgets(
  modules: readonly WebModule[],
): HubWidgetData[] {
  return modules
    .flatMap((module, index) =>
      module.hub?.widget
        ? [
            {
              moduleId: module.id,
              title: module.title,
              widget: module.hub.widget,
              wide: module.hub.widgetSize === "wide",
              side: module.hub.widgetSize === "side",
              order: module.hub.widgetOrder ?? DEFAULT_WIDGET_ORDER,
              index,
            },
          ]
        : [],
    )
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ order: _order, index: _index, ...widget }) => widget);
}

/** Der Hero der Startseite: genau einer, der erste angemeldete in Modulreihenfolge. */
export function pickHubHero(
  modules: readonly WebModule[],
): ComponentType | undefined {
  return modules.find((module) => module.hub?.hero)?.hub?.hero;
}

const reportDateFormat = new Intl.DateTimeFormat("de-DE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function WidgetFrame({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <ErrorBoundary
      fallback={(_error, reset) => (
        <ErrorState
          title="Widget nicht verfügbar"
          message={`Die Anzeige „${title}“ konnte nicht geladen werden. Der Rest der Übersicht ist nicht betroffen.`}
          onRetry={reset}
          retryLabel="Widget neu laden"
        />
      )}
    >
      <Suspense
        fallback={
          <LoadingState label={`${title} wird geladen …`} className="h-full" />
        }
      >
        {children}
      </Suspense>
    </ErrorBoundary>
  );
}

function HeroFrame({ hero: Hero }: { hero: ComponentType }) {
  // Fällt der Kopf aus, bleibt der Rest des Hubs ohne Lücke stehen.
  return (
    <ErrorBoundary fallback={() => null}>
      <Suspense fallback={null}>
        <Hero />
      </Suspense>
    </ErrorBoundary>
  );
}

function TileMetricFrame({ metric: Metric }: { metric: ComponentType }) {
  return (
    <ErrorBoundary fallback={() => <span>Kennzahl nicht verfügbar</span>}>
      <Suspense fallback={<span>Wird geladen …</span>}>
        <Metric />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Das Raster für Anlege-Zeile und Kacheln. Die Spaltenzahl folgt der Breite
 * des Kachelbereichs (Container Query auf `hub-tiles`), nicht dem Fenster:
 * vier Spalten, sobald jede Kachel „Werksregister“ einzeilig fasst (11,5 rem),
 * sonst drei, sonst zwei. Breite = n × 11,5 rem + (n − 1) × Abstand (1 rem).
 * Unter 24 rem (zwei Spalten, schmaler als eine volle Kachel) schrumpfen
 * Schrift und Innenabstand der Kachel, damit der Titel nicht umbricht.
 */
const hubGridClass =
  "m-0 grid grid-cols-2 gap-[var(--space-2)] @[36.5rem]:grid-cols-3 @[49rem]:grid-cols-4";

/** Kennzahl in einer Zeile; bei Platzmangel Auslassung und `title` mit dem vollen Text. */
function TileMetricLine({ metric }: { metric?: ComponentType }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      return;
    }
    const sync = () => {
      const text = node.textContent?.trim() ?? "";
      if (text) {
        node.title = text;
      } else {
        node.removeAttribute("title");
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(node, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, []);
  return (
    <TileMeta className="mt-0.5 block h-4 justify-start font-mono leading-4">
      <span ref={ref} className="block truncate">
        {metric && <TileMetricFrame metric={metric} />}
      </span>
    </TileMeta>
  );
}

function HubTile({ tile }: { tile: HubTileData }) {
  const Icon = tile.icon;
  return (
    <Tile
      asChild
      className="h-full @max-[24rem]:pr-3 @max-[24rem]:pl-5 @max-[20rem]:pr-2 @max-[20rem]:pl-4"
    >
      <Link to={tile.to} data-hub-tile={tile.moduleId}>
        <span className="flex flex-col items-start gap-2">
          <span
            data-hub-tile-icon=""
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center border-[length:var(--border-mid)] border-line bg-surface-2 text-accent"
          >
            <Icon className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <span className="block w-full min-w-0">
            <TileTitle
              breakAnywhere={false}
              className="mb-0 whitespace-nowrap text-base @max-[24rem]:text-sm @max-[20rem]:text-xs"
            >
              {tile.title}
            </TileTitle>
            <TileMetricLine metric={tile.metric} />
          </span>
        </span>
      </Link>
    </Tile>
  );
}

/** Flache Zeile mit den Anlege-Aktionen, dieselben Einträge wie im Menü „+ Neu“. */
function HubCreateRow({ modules }: { modules: readonly WebModule[] }) {
  const entries = useMemo(() => buildCreateEntries(modules), [modules]);
  if (entries.length === 0) {
    return null;
  }
  return (
    <div data-hub-create="" className="space-y-[var(--space-1)]">
      <h2
        id="hub-create"
        className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint"
      >
        Neu anlegen
      </h2>
      <ul aria-labelledby="hub-create" className={hubGridClass}>
        {entries.map((entry) => (
          <li key={entry.key} className="min-w-0 list-none">
            <Link
              to={entry.to}
              data-hub-create-link=""
              title={`+ ${entry.label}`}
              className={cn(
                createMenuTriggerClass,
                "w-full min-w-0 justify-start overflow-hidden",
              )}
            >
              <span className="truncate">+ {entry.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface HubProps {
  modules?: readonly WebModule[];
  /** Zeitpunkt für Datum und Begrüßung; ohne Angabe jetzt. */
  now?: Date;
}

export function Hub({ modules = registeredModules, now }: HubProps) {
  const [today] = useState(() => now ?? new Date());
  const session = useQuery<SessionProfile | null>({
    queryKey: sessionQueryKey,
    queryFn: ({ signal }) => fetchSession(signal),
    enabled: false,
  });
  const name = session.data?.name;
  const greeting = greetingFor(today);

  const tiles = useMemo(() => buildHubTiles(modules), [modules]);
  const allWidgets = useMemo(() => buildHubWidgets(modules), [modules]);
  const sideWidgets = allWidgets.filter((widget) => widget.side);
  const widgets = allWidgets.filter((widget) => !widget.side);
  const Hero = useMemo(() => pickHubHero(modules), [modules]);

  return (
    <div className="space-y-8">
      {Hero && <HeroFrame hero={Hero} />}
      <section className="min-w-0 space-y-3">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Lagebericht vom{" "}
          <time dateTime={isoDay(today)}>{reportDateFormat.format(today)}</time>
        </p>
        <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
          {name ? `${greeting}, ${name}` : greeting}
        </h1>
      </section>

      <div
        className={
          sideWidgets.length > 0
            ? "grid grid-cols-1 gap-[var(--space-3)] lg:grid-cols-[minmax(0,1fr)_clamp(22rem,26vw,26rem)]"
            : undefined
        }
      >
        <section
          aria-labelledby="hub-apps"
          data-hub-tiles=""
          className="@container min-w-0 space-y-[var(--space-3)]"
        >
          <HubCreateRow modules={modules} />
          <div className="space-y-[var(--space-1)]">
            <h2
              id="hub-apps"
              className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint"
            >
              Apps
            </h2>
            {tiles.length > 0 ? (
              <div className={hubGridClass}>
                {tiles.map((tile) => (
                  <HubTile key={tile.moduleId} tile={tile} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="Noch keine Apps eingehängt"
                description="Module erscheinen hier, sobald sie sich mit einem Navigationseintrag in der Shell anmelden."
              />
            )}
          </div>
        </section>

        {sideWidgets.length > 0 && (
          <div data-hub-side="" className="min-w-0 space-y-[var(--space-3)]">
            {sideWidgets.map(({ moduleId, title, widget: Widget }) => (
              <div
                key={moduleId}
                data-hub-widget={moduleId}
                className="min-w-0"
              >
                <WidgetFrame title={title}>
                  <Widget />
                </WidgetFrame>
              </div>
            ))}
          </div>
        )}
      </div>

      {widgets.length > 0 && (
        <section
          aria-labelledby="hub-widgets"
          className="space-y-[var(--space-1)]"
        >
          <h2
            id="hub-widgets"
            className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint"
          >
            Meldungen der Apps
          </h2>
          <div className="grid grid-cols-1 gap-[var(--space-3)] md:grid-cols-2">
            {widgets.map(({ moduleId, title, widget: Widget, wide }) => (
              <div
                key={moduleId}
                data-hub-widget={moduleId}
                className={wide ? "min-w-0 md:col-span-2" : "min-w-0"}
              >
                <WidgetFrame title={title}>
                  <Widget />
                </WidgetFrame>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
