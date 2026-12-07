// @vitest-environment jsdom
import { Boxes } from "lucide-react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WebModule } from "../modules";
import { Shell } from "./shell";
import { ThemeProvider } from "./theme";

function createTestModules(count: number): WebModule[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `mod-${idx + 1}`,
    title: `Modul ${idx + 1}`,
    icon: Boxes,
    routes: [{ path: idx === 0 ? "/" : `/mod-${idx + 1}`, element: null }],
    nav: { label: `App ${idx + 1}`, order: idx + 1 },
  }));
}

describe("Shell App-Übersicht & Tastaturbedienung", () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalResizeObserver;
    document.body.innerHTML = "";
  });

  it("öffnet die App-Übersicht über „Alle Apps“, navigiert per Pfeiltasten und schließt mit Esc", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <MemoryRouter initialEntries={["/mod-2"]}>
            <ThemeProvider initialTheme="dark">
              <Shell
                modules={createTestModules(7)}
                tafelControl={<button type="button">Werbung-Test</button>}
              >
                <div>Inhalt</div>
              </Shell>
            </ThemeProvider>
          </MemoryRouter>,
        );
      });

      const allAppsBtn = Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.includes("Alle Apps"),
      );
      expect(allAppsBtn).toBeDefined();

      act(() => {
        allAppsBtn?.click();
      });

      const dialog = document.body.querySelector(
        '[role="dialog"][aria-label="App-Übersicht"]',
      );
      expect(dialog).not.toBeNull();

      // Alle 7 Modul-Apps + Bausteine tauchen als Kacheln auf.
      const tiles = Array.from(
        dialog?.querySelectorAll<HTMLAnchorElement>(
          '[data-launcher-tile="true"]',
        ) ?? [],
      );
      expect(tiles).toHaveLength(8);
      expect(tiles[1]?.getAttribute("aria-current")).toBe("page");

      // Tastatursteuerung per Pfeiltasten, Pos1 und Ende.
      act(() => {
        tiles[0]?.focus();
      });
      expect(document.activeElement).toBe(tiles[0]);

      act(() => {
        tiles[0]?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles[1]);

      act(() => {
        tiles[1]?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "End", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles[7]);

      act(() => {
        tiles[7]?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Home", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles[0]);

      // Mobiler Systembereich enthält Werbung und Hell/Dunkel.
      expect(dialog?.textContent).toContain("Werbung-Test");
      const mobileThemeBtn = dialog?.querySelector<HTMLButtonElement>(
        'button[aria-label="Zum hellen Modus wechseln"]',
      );
      expect(mobileThemeBtn).not.toBeNull();

      act(() => {
        mobileThemeBtn?.click();
      });
      expect(
        dialog?.querySelector(
          'button[aria-label="Zum dunklen Modus wechseln"]',
        ),
      ).not.toBeNull();

      // Escape schließt die Übersicht.
      act(() => {
        dialog?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(
        document.body.querySelector(
          '[role="dialog"][aria-label="App-Übersicht"]',
        ),
      ).toBeNull();
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("öffnet die App-Übersicht über den Handy-Menüknopf", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <MemoryRouter initialEntries={["/"]}>
            <ThemeProvider initialTheme="light">
              <Shell modules={createTestModules(3)}>
                <div>Inhalt</div>
              </Shell>
            </ThemeProvider>
          </MemoryRouter>,
        );
      });

      const mobileBtn = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Alle Apps und Menü öffnen"]',
      );
      expect(mobileBtn).not.toBeNull();

      act(() => {
        mobileBtn?.click();
      });

      const dialog = document.body.querySelector(
        '[role="dialog"][aria-label="App-Übersicht"]',
      );
      expect(dialog).not.toBeNull();
      expect(dialog?.className).toContain("h-dvh");
      expect(
        dialog?.querySelectorAll('[data-launcher-tile="true"]'),
      ).toHaveLength(4);
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
