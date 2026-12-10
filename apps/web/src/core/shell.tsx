import { LayoutGrid, Menu, Moon, Sun } from "lucide-react";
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
import {
  type ModuleMenuPosition,
  modules as registeredModules,
  type WebModule,
} from "../modules";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  NavMenuTrigger,
} from "../ui";
import { AppLauncher } from "./app-launcher";
import { buildCreateEntries, CreateMenu } from "./create-menu";
import { ErrorBoundary } from "./error-boundary";
import { MainframeStatus } from "./mainframe-status";
import { ProfileTabsProvider } from "./profile-tabs";
import { TafelSlotProvider } from "./tafel-slot";
import { useTheme } from "./theme";

export const MAX_INLINE_NAV_ITEMS = 6;

/** Beschriftung der Navigationsgruppen; Module verweisen nur über die Id darauf. */
export const NAV_GROUP_LABELS: Readonly<Record<string, string>> = {
  members: "Mitglieder",
  konstruktion: "Konstruktion",
};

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

export interface NavSubEntry {
  key: string;
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
  moduleId?: string;
}

export interface NavEntry {
  key: string;
  moduleId?: string;
  moduleTitle?: string;
  to?: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
  accent?: boolean;
  logo?: ComponentType<SVGProps<SVGSVGElement>>;
  group?: string;
  position?: ModuleMenuPosition;
  items?: readonly NavSubEntry[];
}

export interface LauncherEntry {
  key: string;
  moduleId?: string;
  moduleTitle?: string;
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
  accent?: boolean;
}

/**
 * Fasst Einträge mit gleicher Gruppen-Id zu einem Dropdown zusammen. Die Gruppen
 * stehen am Ende der linken Reihe, in der Reihenfolge ihres ersten Eintrags.
 */
function applyNavGroups(entries: readonly NavEntry[]): NavEntry[] {
  const plain: NavEntry[] = [];
  const groups = new Map<string, NavSubEntry[]>();
  for (const entry of entries) {
    if (entry.group && entry.to && entry.position !== "right") {
      const items = groups.get(entry.group) ?? [];
      items.push({
        key: entry.key,
        to: entry.to,
        label: entry.label,
        icon: entry.icon,
        end: entry.end,
        moduleId: entry.moduleId,
      });
      groups.set(entry.group, items);
    } else {
      plain.push(entry);
    }
  }
  const grouped: NavEntry[] = [...groups].map(([id, items]) => ({
    key: `group:${id}`,
    label: NAV_GROUP_LABELS[id] ?? id,
    icon: items[0]?.icon ?? LayoutGrid,
    position: "left",
    items,
  }));
  const rightStart = plain.findIndex((entry) => entry.position === "right");
  return rightStart < 0
    ? [...plain, ...grouped]
    : [...plain.slice(0, rightStart), ...grouped, ...plain.slice(rightStart)];
}

export function buildNavEntries(modules: readonly WebModule[]): NavEntry[] {
  const collected: Array<NavEntry & { order: number }> = [];

  for (const module of modules) {
    if (module.menuItems && module.menuItems.length > 0) {
      for (const item of module.menuItems) {
        if (item.items && item.items.length > 0) {
          collected.push({
            key: `${module.id}:${item.label}`,
            moduleId: module.id,
            moduleTitle: module.title,
            label: item.label,
            icon: item.icon ?? module.icon,
            order: item.order,
            position: item.position ?? "left",
            items: item.items.map((sub) => ({
              key: `${module.id}:${sub.to}`,
              to: sub.to,
              label: sub.label,
              icon: sub.icon ?? item.icon ?? module.icon,
              end: sub.end ?? sub.to === "/",
            })),
          });
        } else if (item.to) {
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
            group: item.group,
            position: item.position ?? "left",
          });
        }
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
        logo: module.nav?.logo,
        group: navConfig.group,
        position: "left",
      });
    }
  }

  collected.sort((a, b) => a.order - b.order);
  const sorted: NavEntry[] = collected.map(
    ({ order: _order, ...entry }) => entry,
  );
  const fromModules = applyNavGroups(sorted);

  const hasRootModule = fromModules.some(
    (entry) => entry.to === "/" || entry.items?.some((sub) => sub.to === "/"),
  );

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
            position: "left" as const,
          },
        ]),
    ...fromModules,
  ];
}

export function buildLauncherEntries(
  entries: readonly NavEntry[],
): LauncherEntry[] {
  const result: LauncherEntry[] = [];
  for (const entry of entries) {
    if (entry.items && entry.items.length > 0) {
      for (const sub of entry.items) {
        result.push({
          key: sub.key,
          moduleId: entry.moduleId,
          moduleTitle: entry.label,
          to: sub.to,
          label: sub.label,
          icon: sub.icon,
          end: sub.end,
        });
      }
    } else if (entry.to) {
      result.push({
        key: entry.key,
        moduleId: entry.moduleId,
        moduleTitle: entry.moduleTitle,
        to: entry.to,
        label: entry.label,
        icon: entry.icon,
        end: entry.end,
        accent: entry.accent,
      });
    }
  }
  return result;
}

function isRouteActiveForModule(
  moduleId: string | undefined,
  pathname: string,
  moduleById: ReadonlyMap<string, WebModule>,
): boolean {
  const mod = moduleId ? moduleById.get(moduleId) : undefined;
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

function isSubEntryActive(
  sub: NavSubEntry,
  pathname: string,
  moduleById: ReadonlyMap<string, WebModule>,
): boolean {
  return (
    Boolean(matchPath({ path: sub.to, end: sub.end ?? false }, pathname)) ||
    isRouteActiveForModule(sub.moduleId, pathname, moduleById)
  );
}

function isNavEntryActive(
  entry: NavEntry,
  pathname: string,
  moduleById: ReadonlyMap<string, WebModule>,
): boolean {
  if (entry.items && entry.items.length > 0) {
    return entry.items.some((sub) =>
      isSubEntryActive(sub, pathname, moduleById),
    );
  }
  if (
    entry.to &&
    matchPath({ path: entry.to, end: entry.end ?? false }, pathname)
  ) {
    return true;
  }
  return isRouteActiveForModule(entry.moduleId, pathname, moduleById);
}

function isLauncherEntryActive(
  entry: LauncherEntry,
  pathname: string,
  moduleById: ReadonlyMap<string, WebModule>,
): boolean {
  if (matchPath({ path: entry.to, end: entry.end ?? false }, pathname)) {
    return true;
  }
  return isRouteActiveForModule(entry.moduleId, pathname, moduleById);
}

function NavGroupMenu({
  entry,
  active,
  isSubActive,
}: {
  entry: NavEntry;
  active: boolean;
  isSubActive: (sub: NavSubEntry) => boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <NavMenuTrigger active={active}>{entry.label}</NavMenuTrigger>
      </DropdownMenuTrigger>
      <DropdownMenuContent data-theme="dark">
        {entry.items?.map((sub) => {
          const subActive = isSubActive(sub);
          return (
            <DropdownMenuItem
              key={sub.key}
              asChild
              active={subActive}
              className="font-wide text-xs uppercase tracking-[0.06em]"
            >
              <Link to={sub.to} aria-current={subActive ? "page" : undefined}>
                <span>{sub.label}</span>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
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
  const leftEntries = useMemo(
    () => navEntries.filter((entry) => entry.position !== "right"),
    [navEntries],
  );
  const rightEntries = useMemo(
    () => navEntries.filter((entry) => entry.position === "right"),
    [navEntries],
  );
  const createEntries = useMemo(() => buildCreateEntries(modules), [modules]);
  const hasRightControls = rightEntries.length > 0 || createEntries.length > 0;
  const launcherEntries = useMemo(
    () => buildLauncherEntries(navEntries),
    [navEntries],
  );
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
    Math.min(leftEntries.length, MAX_INLINE_NAV_ITEMS),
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
      const maxInline = Math.min(leftEntries.length, MAX_INLINE_NAV_ITEMS);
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
      const rightEls = Array.from(
        row.querySelectorAll<HTMLElement>("[data-measure-right]"),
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
      const rightWidth = rightEls.reduce(
        (sum, el, idx) =>
          sum +
          Math.ceil(el.getBoundingClientRect().width) +
          (idx > 0 ? gap : 0),
        0,
      );
      const leftAvailable =
        availableWidth - (rightWidth > 0 ? rightWidth + gap : 0);
      const moreWidth = Math.ceil(moreEl.getBoundingClientRect().width);

      if (leftEntries.length <= MAX_INLINE_NAV_ITEMS) {
        const totalAll =
          itemWidths.reduce((sum, width) => sum + width, 0) +
          gap * Math.max(0, itemWidths.length - 1);
        // „Alle Apps“ steht immer links vor den Einträgen und braucht ebenfalls Platz.
        if (totalAll + gap + moreWidth <= leftAvailable) {
          setVisibleCount(leftEntries.length);
          return;
        }
      }

      let used = 0;
      let count = 0;
      for (let i = 0; i < maxInline; i++) {
        const width = itemWidths[i] ?? 0;
        const withNext = (count === 0 ? 0 : used + gap) + width;
        const neededWithMore = withNext + gap + moreWidth;
        if (neededWithMore <= leftAvailable) {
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
  }, [leftEntries, rightEntries]);

  const clampedVisibleCount = Math.min(visibleCount, leftEntries.length);
  const visibleEntries = leftEntries.slice(0, clampedVisibleCount);
  const hiddenEntries = leftEntries.slice(clampedVisibleCount);
  const hasActiveHiddenEntry = hiddenEntries.some((entry) =>
    isNavEntryActive(entry, location.pathname, moduleById),
  );

  function renderNavEntry(entry: NavEntry) {
    const MenuComponent = moduleById.get(entry.key)?.menuComponent;
    if (MenuComponent) {
      return <MenuComponent key={entry.key} label={entry.label} />;
    }

    const active = isNavEntryActive(entry, location.pathname, moduleById);
    if (entry.items && entry.items.length > 0) {
      return (
        <NavGroupMenu
          key={entry.key}
          entry={entry}
          active={active}
          isSubActive={(sub) =>
            isSubEntryActive(sub, location.pathname, moduleById)
          }
        />
      );
    }

    if (!entry.to) {
      return null;
    }

    const Logo = entry.logo;
    return (
      <NavLink
        key={entry.key}
        to={entry.to}
        end={entry.end}
        className={cn(
          "group inline-flex h-11 shrink-0 items-center whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none no-underline hover:no-underline fx-transition-fast",
          entry.accent
            ? active
              ? "border-neon bg-orange text-on-orange fx-glow"
              : "border-orange bg-orange text-on-orange hover:border-neon hover:fx-glow"
            : active
              ? "border-neon text-white fx-glow-active"
              : "border-transparent text-white hover:border-anthracite",
        )}
      >
        {Logo && <Logo className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />}
        {entry.label}
      </NavLink>
    );
  }

  const shellModules = modules.filter((module) => module.shell !== undefined);
  const headerControls = shellModules.flatMap((module) =>
    module.shell?.headerControl
      ? [
          {
            id: module.id,
            Component: module.shell.headerControl,
            alwaysVisible: module.shell.headerControlAlwaysVisible,
          },
        ]
      : [],
  );
  const belowHeaderSlots = shellModules.flatMap((module) =>
    module.shell?.belowHeader
      ? [{ id: module.id, Component: module.shell.belowHeader }]
      : [],
  );
  const belowMainSlots = shellModules.flatMap((module) =>
    module.shell?.belowMain
      ? [{ id: module.id, Component: module.shell.belowMain }]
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
      ? headerControls
          .filter((control) => !control.alwaysVisible)
          .map(({ id, Component }) => <Component key={id} />)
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
        className="sticky top-0 z-20 bg-black text-white"
      >
        {/* Zeile 1: Systemleiste */}
        <div className="mx-auto flex h-[var(--head-sys-height)] max-w-[var(--content-width)] items-center justify-between gap-1 px-2 sm:gap-4 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-3 text-white no-underline hover:no-underline"
          >
            <span className="border-[length:var(--border-mid)] border-neon bg-orange px-1 py-1 text-xl font-black font-wider leading-none tracking-[-0.02em] text-on-orange fx-glow sm:px-3 sm:py-1.5 sm:text-[26px]">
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
            className="flex shrink-0 items-center justify-end gap-1 sm:gap-2"
          >
            <MainframeStatus />
            {headerControls
              .filter((control) => control.alwaysVisible)
              .map(({ id, Component }) => (
                <Component key={id} />
              ))}
            {accountControl}
            <div
              data-slot="tafel-control"
              className="hidden shrink-0 items-center md:flex empty:hidden"
            >
              {resolvedTafelControl}
            </div>

            <Button
              size="icon"
              variant="ghost"
              onClick={toggleTheme}
              aria-label={nextThemeLabel}
              title={nextThemeLabel}
              className="hidden md:inline-flex"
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
            </Button>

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

        {/* Zeile 2: Hauptmenü (Desktop, auf dem Handy bleiben rechts angepinnte Aktionen sichtbar) */}
        <div
          className={cn(
            "border-t border-line-soft",
            !hasRightControls && "hidden md:block",
          )}
        >
          <div className="mx-auto flex h-[var(--head-nav-height)] max-w-[var(--content-width)] items-center px-3 sm:px-6">
            <nav
              ref={navRef}
              aria-label="Hauptnavigation"
              className="relative flex w-full min-w-0 flex-nowrap items-center justify-end gap-1 md:justify-start"
            >
              <div className="hidden min-w-0 flex-nowrap items-center gap-1 md:flex">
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

                {visibleEntries.map(renderNavEntry)}
              </div>

              {hasRightControls && (
                <div className="flex shrink-0 items-center gap-1 md:ml-auto">
                  {rightEntries.map(renderNavEntry)}
                  <CreateMenu entries={createEntries} />
                </div>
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
                  {leftEntries.map((entry) => {
                    const hasDropdown = Boolean(
                      moduleById.get(entry.key)?.menuComponent ||
                        (entry.items && entry.items.length > 0),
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
                        {entry.logo && (
                          <span className="mr-2 inline-block w-4" />
                        )}
                        {hasDropdown && <span className="inline-block w-4" />}
                      </span>
                    );
                  })}
                  {rightEntries.map((entry) => (
                    <span
                      key={entry.key}
                      data-measure-right=""
                      className="inline-flex h-11 shrink-0 items-center whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none"
                    >
                      {entry.label}
                    </span>
                  ))}
                  {createEntries.length > 0 && (
                    <span
                      data-measure-right=""
                      className="inline-flex h-11 shrink-0 items-center whitespace-nowrap border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none"
                    >
                      + Neu
                    </span>
                  )}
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
        entries={launcherEntries}
        isEntryActive={(entry) =>
          isLauncherEntryActive(entry, location.pathname, moduleById)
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
        {belowMainSlots.map(({ id, Component }) => (
          <ErrorBoundary key={id}>
            <Component />
          </ErrorBoundary>
        ))}
      </main>

      <footer className="border-t-[length:var(--border)] border-line-soft bg-bg px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[var(--content-width)] flex-wrap items-center justify-between gap-4 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-fg-faint">
          <span>
            © 2026 IBSO™ – Intergalaktische Baustandard Organisation. Alle
            Rechte vorbehalten.
          </span>
          <Link to="/ui" className="text-fg-dim hover:text-accent">
            Bausteine
          </Link>
        </div>
      </footer>
    </div>
  );

  return (
    <TafelSlotProvider>
      <ProfileTabsProvider>
        {providers.reduceRight<ReactNode>(
          (acc, { id, Provider }) => (
            <Provider key={id} availableRoutes={resolvedRoutes}>
              {acc}
            </Provider>
          ),
          shellTree,
        )}
      </ProfileTabsProvider>
    </TafelSlotProvider>
  );
}
