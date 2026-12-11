import { Link } from "react-router";
import type { ModuleCreateEntry, WebModule } from "../modules";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui";

export interface CreateEntry extends ModuleCreateEntry {
  key: string;
  moduleId: string;
}

/** Sammelt die Anlege-Einträge aller Module, aufsteigend nach `order`. */
export function buildCreateEntries(
  modules: readonly WebModule[],
): CreateEntry[] {
  return modules
    .flatMap((module) =>
      (module.create ?? []).map((entry) => ({
        ...entry,
        key: `${module.id}:${entry.to}`,
        moduleId: module.id,
      })),
    )
    .sort((a, b) => a.order - b.order);
}

export const createMenuTriggerClass =
  "inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-[length:var(--border)] border-orange bg-orange px-3.5 text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none text-on-orange no-underline fx-transition-fast hover:border-neon hover:fx-glow data-[state=open]:border-neon data-[state=open]:fx-glow";

/**
 * Radix gibt den Fokus nach dem Schließen in einem eigenen Timer an „+ Neu“
 * zurück. Hat die Zielseite den Fokus zu diesem Zeitpunkt schon gesetzt (etwa
 * das Eingabefeld im Feed nach `?neu=1`), würde der Timer ihn überschreiben.
 * Deshalb nur zurückgeben, wenn der Fokus sonst nirgends liegt.
 */
export function keepFocusIfPlaced(event: Event) {
  const active = document.activeElement;
  if (active && active !== document.body) {
    event.preventDefault();
  }
}

export function CreateMenu({ entries }: { entries: readonly CreateEntry[] }) {
  if (entries.length === 0) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={createMenuTriggerClass}>
        + Neu
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-theme="dark"
        align="end"
        aria-label="Neu anlegen"
        onCloseAutoFocus={keepFocusIfPlaced}
        className="min-w-56"
      >
        {entries.map((entry) => {
          const Icon = entry.icon;
          return (
            <DropdownMenuItem
              key={entry.key}
              asChild
              className="font-wide text-xs uppercase tracking-[0.06em]"
            >
              <Link to={entry.to}>
                {Icon && (
                  <Icon
                    className="h-4 w-4 shrink-0 text-orange"
                    aria-hidden="true"
                  />
                )}
                <span>{entry.label}</span>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
