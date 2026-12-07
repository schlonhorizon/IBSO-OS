import { Layers, LayoutGrid, Menu, Moon, Sun } from "lucide-react";
import {
  type ComponentType,
  type MouseEvent,
  type ReactNode,
  type SVGProps,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Link,
  matchPath,
  NavLink,
  type RouteObject,
  useLocation,
} from "react-router";
import { modules as registeredModules, type WebModule } from "../modules";
import { cn } from "../ui";
import { AppLauncher } from "./app-launcher";
import { ErrorBoundary } from "./error-boundary";
import { MainframeStatus } from "./mainframe-status";
import { useTheme } from "./theme";

export const MAX_INLINE_NAV_ITEMS = 6;

export interface ShellProps {
  children: ReactNode;
  modules?: readonly WebModule[];
  availableRoutes?: ReadonlySet<string>;
  tafelControl?: ReactNode;
  accountControl?: ReactNode;
}

function normalizeRoutePath(path: string): string {
  const clean = path.split("?")[0]?.trim() ?? "";
  if (!clean || clean === "/") {
    return "/";
  }
  return clean.startsWith("/") ? clean : `/${clean}`;
}

function joinRoutePath(parent: string, child: string): string {
  if (child.startsWith("/")) {
    return normalizeRoutePath(child);
  }
  const base = parent === "/" ? "" : parent.replace(/\/+$/, "");
  const suffix = child.replace(/^\/+/, "");
  return normalizeRoutePath(`${base}/${suffix}`);
}

function walkRoutes(
  routes: readonly RouteObject[],
  parentPath: string,
  out: Set<string>,
): void {
  for (const route of routes) {
    if (route.path === "*") {
      continue;
    }
    const currentPath =
      typeof route.path === "string" && route.path.length > 0
        ? joinRoutePath(parentPath, route.path)
        : parentPath;
    if (
      typeof route.path === "string" &&
      route.path.length > 0 &&
      !currentPath.includes("*")
    ) {
      out.add(currentPath);
    }
    if (route.children && route.children.length > 0) {
      walkRoutes(route.children, currentPath, out);
    }
  }
}

export function collectRoutePaths(
  routes: readonly RouteObject[],
): ReadonlySet<string> {
  const paths = new Set<string>();
  walkRoutes(routes, "", paths);
  return paths;
}

export function collectModuleRoutePaths(
  moduleList: readonly WebModule[],
): ReadonlySet<string> {
  const paths = new Set<string>(["/", "/ui"]);
  for (const mod of moduleList) {
    walkRoutes(mod.routes, "", paths);
  }
  return paths;
}

export interface NavEntry {
  key: string;
  moduleId?: string;
  moduleTitle?: string;
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
  accent?: boolean;
}

export function buildNavEntries(modules: readonly WebModule[]): NavEntry[] {
  const collected: Array<NavEntry & { order: number }> = [];

  for (const module of modules) {
    if (module.menuItems && module.menuItems.length > 0) {
      for (const item of module.menuItems) {
        collected.push({
          key: `${module.id}:${item.to}`,
          moduleId: module.id,
          moduleTitle: module.title,
          to: item.to,
          label: item.label,
          icon: item.icon ?? module.icon,
          order: item.order,
          end: item.end ?? item.to === "/",
          accent: item.accent,
        });
      }
    } else if (module.nav || module.menu) {
      const navConfig = module.nav ?? module.menu;
      if (!navConfig) {
        continue;
      }
      const firstPath = module.routes.find((route) => route.path)?.path;
      const to =
        module.nav?.to ??
        (firstPath?.startsWith("/") ? firstPath : `/${module.id}`);
      collected.push({
        key: module.id,
        moduleId: module.id,
        moduleTitle: module.title,
        to,
        label: navConfig.label,
        icon: module.icon,
        order: navConfig.order,
        end: module.nav?.end ?? to === "/",
        accent: module.nav?.accent,
      });
    }
  }

  collected.sort((a, b) => a.order - b.order);
  const fromModules: NavEntry[] = collected.map(
    ({ order: _order, ...entry }) => entry,
  );

  const hasRootModule = fromModules.some((entry) => entry.to === "/");

  return [
    ...(hasRootModule
      ? []
      : [
          {
            key: "home",
            moduleTitle: "System",
            to: "/",
            label: "Übersicht",
            icon: LayoutGrid,
            end: true,
          },
        ]),
    ...fromModules,
    {
      key: "ui",
      moduleTitle: "System",
      to: "/ui",
      label: "Bausteine",
      icon: Layers,
      end: true,
    },
  ];
}

function isNavEntryActive(
  entry: NavEntry,
  pathname: string,
  moduleById: ReadonlyMap<string, WebModule>,
): boolean {
  if (matchPath({ path: entry.to, end: entry.end ?? false }, pathname)) {
    return true;
  }
  const mod = entry.moduleId ? moduleById.get(entry.moduleId) : undefined;
  if (mod && (!mod.menuItems || mod.menuItems.length === 0)) {
    for (const route of mod.routes) {
      if (typeof route.path === "string" && route.path !== "*") {
        const normalized = normalizeRoutePath(route.path);
        if (matchPath({ path: normalized, end: true }, pathname)) {
          return true;
        }
      }
    }
  }
  return false;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function Shell({
  children,
  modules = registeredModules,
  availableRoutes,
  tafelControl,
  accountControl,
}: ShellProps) {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navEntries = useMemo(() => buildNavEntries(modules), [modules]);
  const resolvedRoutes = useMemo(
    () => availableRoutes ?? collectModuleRoutePaths(modules),
    [availableRoutes, modules],
  );
  const moduleById = useMemo(
    () => new Map(modules.map((module) => [module.id, module])),
    [modules],
  );
  const nextThemeLabel =
    theme === "dark"
      ? "Zum hellen Modus wechseln"
      : "Zum dunklen Modus wechseln";

  const [launcherOpen, setLauncherOpen] = useState(false);
  const launcherTriggerRef = useRef<HTMLButtonElement>(null);
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    Math.min(navEntries.length, MAX_INLINE_NAV_ITEMS),
  );
  const navRef = useRef<HTMLElement>(null);
  const measureRowRef = useRef<HTMLDivElement>(null);

  function openLauncher(event: MouseEvent<HTMLButtonElement>) {
    launcherTriggerRef.current = event.currentTarget;
    setLauncherOpen(true);
  }

  function restoreLauncherFocus(event: Event) {
    event.preventDefault();
    launcherTriggerRef.current?.focus();
    launcherTriggerRef.current = null;
  }

  // Bei Routenwechsel App-Übersicht schließen.
  const prevPathRef = useRef(location.pathname);
  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      setLauncherOpen(false);
    }
  }, [location.pathname]);

  useIsomorphicLayoutEffect(() => {
    const recalculate = () => {
      const nav = navRef.current;
      const row = measureRowRef.current;
      const maxInline = Math.min(navEntries.length, MAX_INLINE_NAV_ITEMS);
      if (!nav || !row) {
        setVisibleCount(maxInline);
        return;
      }

      const availableWidth = nav.clientWidth;
      if (availableWidth <= 0) {
        setVisibleCount(maxInline);
        return;
      }

      const itemEls = Array.from(
        row.querySelectorAll<HTMLElement>("[data-measure-item]"),
      );
      const moreEl = row.querySelector<HTMLElement>("[data-measure-more]");
      if (itemEls.length === 0 || !moreEl) {
        setVisibleCount(maxInline);
        return;
      }

      const gap =
        Number.parseFloat(getComputedStyle(row).columnGap || "4") || 4;
      const itemWidths = itemEls.map((el) =>
        Math.ceil(el.getBoundingClientRect().width),
      );
      const moreWidth = Math.ceil(moreEl.getBoundingClientRect().width);

      if (navEntries.length <= MAX_INLINE_NAV_ITEMS) {
        const totalAll =
          itemWidths.reduce((sum, width) => sum + width, 0) +
          gap * Math.max(0, itemWidths.length - 1);
        if (totalAll <= availableWidth) {
          setVisibleCount(navEntries.length);
          return;
        }
      }

      let used = 0;
      let count = 0;
      for (let i = 0; i < maxInline; i++) {
        const width = itemWidths[i] ?? 0;
        const withNext = (count === 0 ? 0 : used + gap) + width;
        const neededWithMore = withNext + gap + moreWidth;
        if (neededWithMore <= availableWidth) {
          used = withNext;
          count += 1;
        } else {
          break;
        }
      }
      setVisibleCount(count);
    };

    recalculate();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined" && navRef.current) {
      observer = new ResizeObserver(recalculate);
      observer.observe(navRef.current);
    }

    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => {
        if (!cancelled) {
          recalculate();
        }
      });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [navEntries]);

  const clampedVisibleCount = Math.min(visibleCount, navEntries.length);
  const visibleEntries = navEntries.slice(0, clampedVisibleCount);
  const hiddenEntries = navEntries.slice(clampedVisibleCount);
  const showAllApps =
    navEntries.length > MAX_INLINE_NAV_ITEMS || hiddenEntries.length > 0;
  const hasActiveHiddenEntry = hiddenEntries.some((entry) =>
    isNavEntryActive(entry, location.pathname, moduleById),
  );

  const shellModules = modules.filter((module) => module.shell !== undefined);
  const headerControls = shellModules.flatMap((module) =>
    module.shell?.headerControl
      ? [{ id: module.id, Component: module.shell.headerControl }]
      : [],
  );
  const belowHeaderSlots = shellModules.flatMap((module) =>
    module.shell?.belowHeader
      ? [{ id: module.id, Component: module.shell.belowHeader }]
      : [],
  );
  const overlaySlots = shellModules.flatMap((module) =>
    module.shell?.overlay
      ? [{ id: module.id, Component: module.shell.overlay }]
      : [],
  );
  const providers = shellModules.flatMap((module) =>
    module.shell?.Provider
      ? [{ id: module.id, Provider: module.shell.Provider }]
      : [],
  );

  const resolvedTafelControl =
    tafelControl ??
    (headerControls.length > 0
      ? headerControls.map(({ id, Component }) => <Component key={id} />)
      : null);

  const shellTree = (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:border-[length:var(--border)] focus:border-blue focus:bg-black focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:font-bold focus:uppercase focus:text-white"
      >
        Zum Inhalt springen
      </a>

      <header
        data-theme="dark"
        className="sticky top-0 z-20 bg-black text-white fx-truss"
      >
        {/* Zeile 1: Systemleiste */}
        <div className="mx-auto flex h-[var(--head-sys-height)] max-w-[var(--content-width)] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 shrink-0 items-center gap-3 text-white no-underline hover:no-underline"
          >
            <span className="border-[length:var(--border-mid)] border-neon bg-orange px-2.5 py-1 text-xl font-black font-wider leading-none tracking-[-0.02em] text-on-orange fx-glow sm:px-3 sm:py-1.5 sm:text-[26px]">
              IBSO
            </span>
            <span className="hidden text-[11px] font-bold font-wide uppercase leading-tight tracking-[0.12em] text-fg-dim sm:block">
              Intergalaktische
              <br />
              Baustandard Organisation
            </span>
          </Link>

          <div
            data-slot="system-controls"
            className="flex shrink-0 items-center justify-end gap-2"
          >
            <MainframeStatus />
            {accountControl}
            <div
              data-slot="tafel-control"
              className="hidden shrink-0 items-center md:flex empty:hidden"
            >
              {resolvedTafelControl}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={nextThemeLabel}
              title={nextThemeLabel}
              className="hidden h-11 w-11 shrink-0 items-center justify-center border-[length:var(--border)] border-anthracite bg-transparent text-white fx-transition-fast hover:border-neon hover:fx-glow-soft md:inline-flex"
            >
              {theme === "dark" ? (
                <Sun
                  className="h-5 w-5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              ) : (
                <Moon
                  className="h-5 w-5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              onClick={openLauncher}
              aria-label="Alle Apps und Menü öffnen"
              title="Alle Apps"
              aria-haspopup="dialog"
              aria-expanded={launcherOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-[length:var(--border)] border-anthracite bg-transparent text-white fx-transition-fast hover:border-neon hover:fx-glow-soft md:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Zeile 2: Hauptmenü (Desktop) */}
        <div className="hidden border-t border-line-soft md:block">
          <div className="mx-auto flex h-[var(--head-nav-height)] max-w-[var(--content-width)] items-center px-6">
            <nav
              ref={navRef}
              aria-label="Hauptnavigation"
              className="relative flex w-full min-w-0 flex-nowrap items-center gap-1"
            >
              {visibleEntries.map((entry) => {
                const MenuComponent = moduleById.get(entry.key)?.menuComponent;
                if (MenuComponent) {
                  return <MenuComponent key={entry.key} label={entry.label} />;
                }

                return (
                  <NavLink
                    key={entry.key}
                    to={entry.to}
                    end={entry.end}
                    className={({ isActive }) =>
                      cn(
                        "inline-flex h-11 shrink-0 items-center whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none no-underline hover:no-underline fx-transition-fast",
                        entry.accent
                          ? isActive
                            ? "border-neon bg-orange text-on-orange fx-glow"
                            : "border-orange bg-orange text-on-orange hover:border-neon hover:fx-glow"
                          : isActive
                            ? "border-neon text-white fx-glow-active"
                            : "border-transparent text-white hover:border-anthracite",
                      )
                    }
                  >
                    {entry.label}
                  </NavLink>
                );
              })}

              {showAllApps && (
                <button
                  type="button"
                  onClick={openLauncher}
                  aria-haspopup="dialog"
                  aria-expanded={launcherOpen}
                  className={cn(
                    "inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none text-white fx-transition-fast",
                    hasActiveHiddenEntry
                      ? "border-neon fx-glow-active"
                      : "border-anthracite hover:border-neon hover:fx-glow-soft",
                  )}
                >
                  <LayoutGrid
                    className="h-4 w-4 text-orange"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  <span>Alle Apps</span>
                </button>
              )}

              {/* Verdeckte Messzeile zur einzeiligen Überlauferkennung ohne Layoutsprung */}
              <div
                aria-hidden="true"
                className="pointer-events-none invisible absolute inset-x-0 top-0 overflow-hidden"
              >
                <div
                  ref={measureRowRef}
                  className="flex w-max flex-nowrap items-center gap-1"
                >
                  {navEntries.map((entry) => {
                    const hasDropdown = Boolean(
                      moduleById.get(entry.key)?.menuComponent,
                    );
                    return (
                      <span
                        key={entry.key}
                        data-measure-item=""
                        className={cn(
                          "inline-flex h-11 shrink-0 items-center whitespace-nowrap border-[length:var(--border)] text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none",
                          hasDropdown
                            ? "gap-[var(--space-1)] px-[var(--space-2)]"
                            : "px-3.5",
                        )}
                      >
                        <span>{entry.label}</span>
                        {hasDropdown && <span className="inline-block w-4" />}
                      </span>
                    );
                  })}
                  <span
                    data-measure-more=""
                    className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none"
                  >
                    <span className="inline-block w-4" />
                    <span>Alle Apps</span>
                  </span>
                </div>
              </div>
            </nav>
          </div>
        </div>

        <div className="fx-neonline" aria-hidden="true" />
      </header>

      <AppLauncher
        open={launcherOpen}
        onOpenChange={setLauncherOpen}
        onCloseAutoFocus={restoreLauncherFocus}
        entries={navEntries}
        isEntryActive={(entry) =>
          isNavEntryActive(entry, location.pathname, moduleById)
        }
        mobileTafelControl={resolvedTafelControl}
      />

      {belowHeaderSlots.map(({ id, Component }) => (
        <Component key={id} />
      ))}

      {overlaySlots.map(({ id, Component }) => (
        <Component key={id} />
      ))}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[var(--content-width)] flex-1 px-4 pt-8 pb-20 outline-none sm:px-6 sm:pt-10"
      >
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>

      <footer className="border-t-[length:var(--border)] border-line-soft bg-bg px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[var(--content-width)] flex-wrap items-center justify-between gap-4 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-fg-faint">
          <span>
            IBSO · Normen für Bauvorhaben jenseits von Massage-2(A-B)b
          </span>
          <Link to="/ui" className="text-fg-dim hover:text-accent">
            Design-System (/ui)
          </Link>
        </div>
      </footer>
    </div>
  );

  return providers.reduceRight<ReactNode>(
    (acc, { id, Provider }) => (
      <Provider key={id} availableRoutes={resolvedRoutes}>
        {acc}
      </Provider>
    ),
    shellTree,
  );
}
