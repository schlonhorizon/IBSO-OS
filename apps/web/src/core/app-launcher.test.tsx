// @vitest-environment jsdom
import { Boxes } from "lucide-react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  it("fokussiert über „Alle Apps“ die aktive Kachel und gibt den Fokus bei Esc zurück", async () => {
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
        container
          .querySelector<HTMLButtonElement>(
            'button[aria-label="Alle Apps und Menü öffnen"]',
          )
          ?.focus();
        allAppsBtn?.click();
      });

      const dialog = document.body.querySelector(
        '[role="dialog"][aria-label="App-Übersicht"]',
      );
      expect(dialog).not.toBeNull();

      // Alle 7 Modul-Apps tauchen als Kacheln auf (Bausteine steht im Footer).
      const tiles = Array.from(
        dialog?.querySelectorAll<HTMLAnchorElement>(
          '[data-launcher-tile="true"]',
        ) ?? [],
      );
      expect(tiles).toHaveLength(7);
      expect(tiles[1]?.getAttribute("aria-current")).toBe("page");
      expect(document.activeElement).toBe(tiles[1]);

      // Tastatursteuerung per Pfeiltasten, Pos1 und Ende.
      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles[2]);

      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "End", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles[6]);

      act(() => {
        document.activeElement?.dispatchEvent(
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
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(
        document.body.querySelector(
          '[role="dialog"][aria-label="App-Übersicht"]',
        ),
      ).toBeNull();
      await vi.waitFor(() => expect(document.activeElement).toBe(allAppsBtn));
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("fokussiert über den Handy-Menüknopf die erste Kachel ohne aktive App und gibt den Fokus bei Esc zurück", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <MemoryRouter initialEntries={["/unbekannt"]}>
            <ThemeProvider initialTheme="light">
              <Shell
                modules={createTestModules(3)}
                tafelControl={<button type="button">Werbung-Test</button>}
              >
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
      const tiles = dialog?.querySelectorAll('[data-launcher-tile="true"]');
      expect(tiles).toHaveLength(3);
      expect(dialog?.querySelector('[aria-current="page"]')).toBeNull();
      expect(document.activeElement).toBe(tiles?.[0]);

      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
        );
      });
      expect(document.activeElement).toBe(tiles?.[1]);

      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(dialog?.isConnected).toBe(false);
      await vi.waitFor(() => expect(document.activeElement).toBe(mobileBtn));
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("bedient das Normensystem-Dropdown per Tastatur und gibt Fokus bei Esc zurück", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    const dropdownModules: WebModule[] = [
      {
        id: "normen",
        title: "Normen",
        icon: Boxes,
        routes: [
          { path: "/", element: null },
          { path: "/verzeichnis", element: null },
          { path: "/neu", element: null },
        ],
        menuItems: [
          {
            label: "Normensystem",
            order: 1,
            items: [
              { to: "/", label: "Normtafel", end: true },
              { to: "/verzeichnis", label: "Verzeichnis" },
            ],
          },
          {
            to: "/neu",
            label: "+ Neue Norm",
            order: 90,
            accent: true,
            position: "right",
          },
        ],
      },
    ];

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/verzeichnis"]}>
            <ThemeProvider initialTheme="dark">
              <Shell modules={dropdownModules}>
                <div>Inhalt</div>
              </Shell>
            </ThemeProvider>
          </MemoryRouter>,
        );
      });

      const trigger = Array.from(container.querySelectorAll("button")).find(
        (btn) => btn.textContent?.includes("Normensystem"),
      );
      expect(trigger).toBeDefined();
      expect(trigger?.className).toContain("border-neon");
      expect(trigger?.getAttribute("aria-expanded")).toBe("false");

      await act(async () => {
        trigger?.focus();
        trigger?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      });

      expect(trigger?.getAttribute("aria-expanded")).toBe("true");
      const menu = document.body.querySelector('[role="menu"]');
      expect(menu).not.toBeNull();
      expect(menu?.getAttribute("aria-labelledby")).toBe(trigger?.id);

      const items = Array.from(
        menu?.querySelectorAll<HTMLAnchorElement>('a[role="menuitem"]') ?? [],
      );
      expect(items.map((item) => item.textContent)).toEqual([
        "Normtafel",
        "Verzeichnis",
      ]);
      expect(items[1]?.getAttribute("aria-current")).toBe("page");
      expect(document.activeElement).toBe(items[0]);

      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(document.activeElement).toBe(items[1]);

      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(trigger?.getAttribute("aria-expanded")).toBe("false");
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
