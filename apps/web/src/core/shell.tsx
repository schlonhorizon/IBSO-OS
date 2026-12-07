import { Moon, Sun } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { Link, NavLink, type RouteObject } from "react-router";
import { modules as registeredModules, type WebModule } from "../modules";
import { cn } from "../ui";
import { ErrorBoundary } from "./error-boundary";
import { MainframeStatus } from "./mainframe-status";
import { useTheme } from "./theme";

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

interface NavEntry {
  key: string;
  to: string;
  label: string;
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
          to: item.to,
          label: item.label,
          order: item.order,
          end: item.end ?? item.to === "/",
          accent: item.accent,
        });
      }
    } else if (module.menu) {
      const firstPath = module.routes.find((route) => route.path)?.path;
      const to = firstPath?.startsWith("/") ? firstPath : `/${module.id}`;
      collected.push({
        key: module.id,
        to,
        label: module.menu.label,
        order: module.menu.order,
        end: to === "/",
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
      : [{ key: "home", to: "/", label: "Übersicht", end: true }]),
    ...fromModules,
    { key: "ui", to: "/ui", label: "Bausteine", end: true },
  ];
}

export function Shell({
  children,
  modules = registeredModules,
  availableRoutes,
  tafelControl,
  accountControl,
}: ShellProps) {
  const { theme, toggleTheme } = useTheme();
  const navEntries = buildNavEntries(modules);
  const resolvedRoutes = useMemo(
    () => availableRoutes ?? collectModuleRoutePaths(modules),
    [availableRoutes, modules],
  );
  const moduleById = new Map(modules.map((module) => [module.id, module]));
  const nextThemeLabel =
    theme === "dark"
      ? "Zum hellen Modus wechseln"
      : "Zum dunklen Modus wechseln";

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
        <div className="mx-auto flex min-h-[var(--head-height)] max-w-[var(--content-width)] flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:gap-x-6 sm:px-6">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-3.5 text-white no-underline hover:no-underline"
          >
            <span className="border-[length:var(--border-mid)] border-neon bg-orange px-2.5 py-1.5 text-2xl font-black font-wider leading-none tracking-[-0.02em] text-on-orange fx-glow sm:px-3 sm:text-[28px]">
              IBSO
            </span>
            <span className="hidden text-[11px] font-bold font-wide uppercase leading-tight tracking-[0.12em] text-fg-dim sm:block">
              Intergalaktische
              <br />
              Baustandard Organisation
            </span>
          </Link>

          <nav
            aria-label="Hauptnavigation"
            className="order-last flex w-full flex-wrap items-center gap-1 xl:order-none xl:ml-auto xl:w-auto"
          >
            {navEntries.map((entry) => {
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
                      "inline-flex h-11 shrink-0 items-center border-[length:var(--border)] px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none no-underline hover:no-underline fx-transition-fast",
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
          </nav>

          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 xl:ml-0">
            <MainframeStatus />
            {accountControl}
            <div
              data-slot="tafel-control"
              className="flex max-w-full shrink-0 items-center empty:hidden"
            >
              {tafelControl ??
                headerControls.map(({ id, Component }) => (
                  <Component key={id} />
                ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={nextThemeLabel}
              title={nextThemeLabel}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center border-[length:var(--border)] border-anthracite bg-transparent text-white fx-transition-fast hover:border-neon hover:fx-glow-soft"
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
          </div>
        </div>
        <div className="fx-neonline" aria-hidden="true" />
      </header>

      {belowHeaderSlots.map(({ id, Component }) => (
        <Component key={id} />
      ))}

      {overlaySlots.map(({ id, Component }) => (
        <Component key={id} />
      ))}

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[var(--content-width)] flex-1 px-6 pt-10 pb-20 outline-none"
      >
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>

      <footer className="border-t-[length:var(--border)] border-line-soft bg-bg px-6 py-4">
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
