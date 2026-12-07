import { Moon, Sun } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { Link } from "react-router";
import {
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui";
import type { LauncherEntry } from "./shell";
import { useTheme } from "./theme";

const tileSelector = '[data-launcher-tile="true"]';

export interface AppLauncherProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  entries: readonly LauncherEntry[];
  isEntryActive: (entry: LauncherEntry) => boolean;
  mobileTafelControl?: ReactNode;
}

function resolveGridColumns(): number {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(min-width: 640px)").matches
  ) {
    return 3;
  }
  return 2;
}

export function AppLauncher({
  open,
  onOpenChange,
  onCloseAutoFocus,
  entries,
  isEntryActive,
  mobileTafelControl,
}: AppLauncherProps) {
  const { theme, toggleTheme } = useTheme();
  const gridRef = useRef<HTMLDivElement>(null);

  const nextThemeLabel =
    theme === "dark"
      ? "Zum hellen Modus wechseln"
      : "Zum dunklen Modus wechseln";

  function handleOpenAutoFocus(event: Event) {
    const grid = gridRef.current;
    const target =
      grid?.querySelector<HTMLAnchorElement>(
        `${tileSelector}[aria-current="page"]`,
      ) ?? grid?.querySelector<HTMLAnchorElement>(tileSelector);
    if (target) {
      event.preventDefault();
      target.focus();
    }
  }

  function handleGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const grid = gridRef.current;
    if (!grid) {
      return;
    }
    const tiles = Array.from(grid.querySelectorAll<HTMLElement>(tileSelector));
    if (tiles.length === 0) {
      return;
    }
    const currentIndex = tiles.indexOf(document.activeElement as HTMLElement);
    if (currentIndex === -1) {
      return;
    }

    const cols = resolveGridColumns();
    let nextIndex: number | null = null;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = (currentIndex + 1) % tiles.length;
        break;
      case "ArrowLeft":
        nextIndex = (currentIndex - 1 + tiles.length) % tiles.length;
        break;
      case "ArrowDown":
        nextIndex = Math.min(tiles.length - 1, currentIndex + cols);
        break;
      case "ArrowUp":
        nextIndex = Math.max(0, currentIndex - cols);
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = tiles.length - 1;
        break;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      tiles[nextIndex]?.focus();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="xl"
        mobileFullscreen
        aria-label="App-Übersicht"
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={onCloseAutoFocus}
        className="bg-bg fx-truss"
      >
        <DialogHeader className="mb-[var(--space-2)]">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
            IBSO-OS · APPS
          </p>
          <DialogTitle>Alle Apps</DialogTitle>
          <DialogDescription>
            Module und Ansichten · Pfeiltasten zum Wechseln, Esc schließt.
          </DialogDescription>
        </DialogHeader>

        <div className="fx-neonline mb-[var(--space-3)]" aria-hidden="true" />

        <nav
          aria-label="App-Übersicht"
          className="flex-1"
          onKeyDown={handleGridKeyDown}
        >
          <div
            ref={gridRef}
            className="grid grid-cols-2 gap-[var(--space-2)] sm:grid-cols-3"
          >
            {entries.map((entry) => {
              const Icon = entry.icon;
              const active = isEntryActive(entry);
              const showModuleTitle =
                entry.moduleTitle !== undefined &&
                entry.moduleTitle.toLowerCase() !== entry.label.toLowerCase();

              return (
                <Link
                  key={entry.key}
                  to={entry.to}
                  data-launcher-tile="true"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onOpenChange(false)}
                  className={cn(
                    "group flex min-h-28 min-w-0 flex-col justify-between gap-[var(--space-2)] border-[length:var(--border)] p-[var(--space-2)] text-left no-underline hover:no-underline fx-transition-fast",
                    entry.accent
                      ? active
                        ? "border-neon bg-orange text-on-orange fx-glow"
                        : "border-orange bg-orange text-on-orange hover:border-neon hover:fx-nudge hover:fx-shadow-hard"
                      : active
                        ? "border-neon bg-tile text-tile-ink fx-glow-active hover:fx-nudge"
                        : "border-line bg-tile text-tile-ink hover:border-strong hover:fx-nudge hover:fx-shadow-hard",
                  )}
                >
                  <div className="flex items-start justify-between gap-[var(--space-1)]">
                    <span
                      className={cn(
                        "inline-flex h-10 w-10 shrink-0 items-center justify-center border-[length:var(--border-mid)]",
                        entry.accent
                          ? "border-on-orange bg-black text-orange"
                          : active
                            ? "border-neon bg-orange text-on-orange"
                            : "border-line bg-surface-2 text-accent",
                      )}
                    >
                      <Icon
                        className="h-5 w-5"
                        strokeWidth={2.25}
                        aria-hidden="true"
                      />
                    </span>

                    {active && (
                      <span
                        className={cn(
                          "px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]",
                          entry.accent
                            ? "bg-black text-neon"
                            : "bg-orange text-on-orange",
                        )}
                      >
                        Aktiv
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <span className="block wrap-anywhere text-sm font-black font-wide uppercase leading-tight tracking-[0.04em]">
                      {entry.label}
                    </span>
                    {showModuleTitle && (
                      <span
                        className={cn(
                          "mt-0.5 block truncate font-mono text-[11px] font-bold uppercase tracking-[0.08em]",
                          entry.accent ? "text-on-orange" : "text-tile-dim",
                        )}
                      >
                        {entry.moduleTitle}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </nav>

        <section
          aria-label="Systemeinstellungen"
          className="mt-[var(--space-3)] border-t-[length:var(--border)] border-line pt-[var(--space-2)] md:hidden"
        >
          <p className="mb-[var(--space-2)] font-mono text-[11px] font-bold uppercase tracking-[0.1em] text-fg-faint">
            System
          </p>
          <div className="flex flex-wrap items-center gap-[var(--space-2)]">
            {mobileTafelControl && (
              <div
                data-slot="tafel-control-mobile"
                className="flex max-w-full shrink-0 items-center empty:hidden"
              >
                {mobileTafelControl}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={nextThemeLabel}
              title={nextThemeLabel}
              className="inline-flex min-h-11 max-w-full shrink-0 items-center justify-between gap-2.5 border-[length:var(--border)] border-line bg-surface px-3 py-2 text-xs font-extrabold font-wide uppercase tracking-[0.06em] text-fg fx-transition-fast hover:border-neon hover:fx-glow-soft"
            >
              <span className="inline-flex items-center gap-2 whitespace-nowrap">
                {theme === "dark" ? (
                  <Sun
                    className="h-4 w-4 shrink-0"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                ) : (
                  <Moon
                    className="h-4 w-4 shrink-0"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                )}
                <span>Modus</span>
              </span>
              <span
                aria-hidden="true"
                className="inline-flex w-16 shrink-0 items-center justify-center bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-bold uppercase text-fg-dim"
              >
                {theme === "dark" ? "Dunkel" : "Hell"}
              </span>
            </button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
