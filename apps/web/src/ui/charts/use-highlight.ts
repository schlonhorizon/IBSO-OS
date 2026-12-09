import { useId, useState } from "react";

/** Eindeutige, für `url(#…)` taugliche ID. */
export function useChartUid() {
  return `ch${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
}

/**
 * Hervorhebung für Diagramme: Zeiger und Tastaturfokus zeigen kurzfristig (Tooltip),
 * Klick, Enter oder Leertaste heften die Hervorhebung fest, Esc löst sie.
 */
export function useHighlight() {
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const active = hover ?? focus ?? pinned;
  const toggle = (id: string) => setPinned((now) => (now === id ? null : id));

  /** Eigenschaften für ein bedienbares Diagrammelement (HTML oder SVG-Gruppe). */
  const bind = (id: string, label: string) => ({
    role: "button" as const,
    tabIndex: 0,
    "aria-label": label,
    "aria-pressed": pinned === id,
    "data-active": active === id ? "true" : undefined,
    "data-dim": active !== null && active !== id ? "true" : undefined,
    onPointerEnter: () => setHover(id),
    onPointerLeave: () => setHover(null),
    onFocus: () => setFocus(id),
    onBlur: () => setFocus(null),
    onClick: () => toggle(id),
    onKeyDown: (event: { key: string; preventDefault(): void }) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle(id);
      } else if (event.key === "Escape") setPinned(null);
    },
  });

  return { active, pinned, bind, toggle, clear: () => setPinned(null) };
}

export type Highlight = ReturnType<typeof useHighlight>;
