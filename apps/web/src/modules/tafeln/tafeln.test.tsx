// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { TafelDataSnapshot } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../ui";
import { buildTafelnByFormat } from "./catalog";
import { TafelCard } from "./components/tafel-card";
import {
  EINBLENDUNG_DELAY_MS,
  TafelEinblendung,
} from "./components/tafel-einblendung";
import { TafelLaufband } from "./components/tafel-laufband";
import { TafelMasten } from "./components/tafel-masten";
import { TafelToggle } from "./components/tafel-toggle";
import {
  REDUCED_MOTION_QUERY,
  TAFELN_STORAGE_KEY,
  TAFELN_VISIT_MODAL_KEY,
  TafelnProvider,
  WIDE_VIEWPORT_QUERY,
} from "./state";

const FULL_DATA: TafelDataSnapshot = {
  profiles: [
    { id: 1, slug: "tom", name: "Tom", photo: "/team/tom.jpg", isFun: false },
  ],
  series: [{ code: 1100, title: "Fundamente" }],
  norms: [
    {
      id: 1,
      number: 1101,
      part: 0,
      ibsoId: "IBSO 1101",
      seriesCode: 1100,
      title: "Standardfundament",
      blueprintName: "IBSO 1101 - Standardfundament",
      createdById: 1,
      createdByName: "Tom",
      createdBy: {
        id: 1,
        slug: "tom",
        name: "Tom",
        photo: "/team/tom.jpg",
        isFun: false,
      },
      createdAt: new Date().toISOString(),
    },
  ],
};

function mockMatchMedia(options: { wide: boolean; reducedMotion: boolean }) {
  const listeners = new Map<string, Set<(e: MediaQueryListEvent) => void>>();

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => {
      const matches =
        query === WIDE_VIEWPORT_QUERY
          ? options.wide
          : query === REDUCED_MOTION_QUERY
            ? options.reducedMotion
            : false;
      return {
        matches,
        media: query,
        onchange: null,
        addEventListener: (
          _type: string,
          listener: (e: MediaQueryListEvent) => void,
        ) => {
          const set = listeners.get(query) ?? new Set();
          set.add(listener);
          listeners.set(query, set);
        },
        removeEventListener: (
          _type: string,
          listener: (e: MediaQueryListEvent) => void,
        ) => {
          listeners.get(query)?.delete(listener);
        },
        dispatchEvent: () => true,
        addListener: () => {},
        removeListener: () => {},
      };
    },
  });
}

function renderHarness(
  container: HTMLElement,
  props: { initialData?: TafelDataSnapshot; initialEnabled?: boolean } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TafelnProvider
              initialData={props.initialData ?? FULL_DATA}
              initialEnabled={props.initialEnabled}
            >
              <TafelToggle />
              <TafelLaufband />
              <TafelMasten />
              <TafelEinblendung />
            </TafelnProvider>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
  return root;
}

describe("Modul Tafeln – Oberfläche, Schalter, Wechsel & Regeln", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute("data-tafeln");
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("ist beim ersten Besuch aktiv, merkt die Wahl und schaltet Masten, Laufband und Einblendung um", () => {
    mockMatchMedia({ wide: false, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      const toggle = container.querySelector(".tafel-toggle");
      expect(toggle).not.toBeNull();
      expect(toggle?.getAttribute("aria-pressed")).toBe("true");
      expect(toggle?.className).toContain("w-[var(--tafel-toggle-width)]");
      expect(document.documentElement.getAttribute("data-tafeln")).toBe("on");
      expect(container.querySelector(".tafel-mast--left")).not.toBeNull();
      expect(container.querySelector(".tafel-laufband")).not.toBeNull();

      // Ausschalten wirkt überall und wird gemerkt.
      act(() => {
        (toggle as HTMLButtonElement).click();
      });

      expect(toggle?.getAttribute("aria-pressed")).toBe("false");
      expect(document.documentElement.getAttribute("data-tafeln")).toBe("off");
      expect(localStorage.getItem(TAFELN_STORAGE_KEY)).toBe("off");
      expect(container.querySelector(".tafel-mast--left")).toBeNull();
      expect(container.querySelector(".tafel-laufband")).toBeNull();

      // Kein Pop-up wenn ausgeschaltet.
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS + 1000);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  it("wechselt Masten-Plätze versetzt alle 12 s mit Flackern", () => {
    mockMatchMedia({ wide: true, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      const leftS = () =>
        container
          .querySelector('[data-tafel-slot="left-s"] [data-tafel-id]')
          ?.getAttribute("data-tafel-id");
      const rightS = () =>
        container
          .querySelector('[data-tafel-slot="right-s"] [data-tafel-id]')
          ?.getAttribute("data-tafel-id");

      const initialLeftS = leftS();
      const initialRightS = rightS();
      expect(initialLeftS).toBeTruthy();
      expect(initialRightS).toBeTruthy();
      expect(initialLeftS).not.toBe(initialRightS);

      // Nach 12 s wechselt left-s (Offset 0) und flackert; right-s (Offset 2 s) noch nicht.
      act(() => {
        vi.advanceTimersByTime(12_000);
      });
      expect(leftS()).not.toBe(initialLeftS);
      expect(rightS()).toBe(initialRightS);
      expect(
        container.querySelector('[data-tafel-slot="left-s"] .tafel__flash'),
      ).not.toBeNull();

      // Nach weiteren 2 s wechselt right-s.
      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(rightS()).not.toBe(initialRightS);
    } finally {
      act(() => root.unmount());
    }
  });

  it("stoppt Wechsel, Flackern, Balken und Laufband-Scrollen bei prefers-reduced-motion", () => {
    mockMatchMedia({ wide: true, reducedMotion: true });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      const initialLeftS = container
        .querySelector('[data-tafel-slot="left-s"] [data-tafel-id]')
        ?.getAttribute("data-tafel-id");
      expect(container.querySelector(".tafel__bar")).toBeNull();
      expect(container.querySelector(".tafel-laufband--static")).not.toBeNull();
      expect(container.querySelector(".tafel-laufband__track")).toBeNull();

      act(() => {
        vi.advanceTimersByTime(30_000);
      });

      const afterLeftS = container
        .querySelector('[data-tafel-slot="left-s"] [data-tafel-id]')
        ?.getAttribute("data-tafel-id");
      expect(afterLeftS).toBe(initialLeftS);
      expect(container.querySelector(".tafel__flash")).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  it("zeigt auf schmalen Fenstern das Pop-up höchstens einmal pro Besuch mit Schließen-Knöpfen", () => {
    mockMatchMedia({ wide: false, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();

      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS + 100);
      });

      const panel = document.body.querySelector(".tafel-einblendung__panel");
      expect(panel).not.toBeNull();
      expect(sessionStorage.getItem(TAFELN_VISIT_MODAL_KEY)).toBe("1");

      const closeBtn = document.body.querySelector(
        ".tafel-einblendung__close-btn",
      ) as HTMLButtonElement | null;
      expect(closeBtn).not.toBeNull();
      expect(closeBtn?.textContent).toBe("Schließen");

      act(() => {
        closeBtn?.click();
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();
    } finally {
      act(() => root.unmount());
    }

    // Zweiter Mount im selben Besuch: kein zweites Pop-up.
    const container2 = document.createElement("div");
    document.body.appendChild(container2);
    const root2 = renderHarness(container2);
    try {
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS + 1000);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();
    } finally {
      act(() => root2.unmount());
    }
  });

  it("zeigt am Desktop (1600×800) kein Handy-Pop-up", () => {
    mockMatchMedia({ wide: true, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS + 1000);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  it("kopiert bei Klick auf die Tafel „Frisch genormt“ den Bauplannamen und meldet per Toast", async () => {
    mockMatchMedia({ wide: false, reducedMotion: false });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      writable: true,
      configurable: true,
      value: { writeText },
    });

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container);

    try {
      const copyBtn = container.querySelector(
        '.tafel-laufband__chip[title="Bauplanname kopieren"]',
      ) as HTMLButtonElement | null;
      expect(copyBtn).not.toBeNull();

      await act(async () => {
        copyBtn?.click();
      });

      expect(writeText).toHaveBeenCalledWith("IBSO 1101 - Standardfundament");
      expect(document.body.textContent).toContain("Bauplanname kopiert");
    } finally {
      act(() => root.unmount());
    }
  });

  it("verwendet keine werbetypischen Namen, keine Inline-Styles, nur --tafel-Tokens und lokales Open Sans", () => {
    const moduleDir = import.meta.dirname;
    const files = [
      ...readdirSync(moduleDir),
      ...readdirSync(resolve(moduleDir, "components")),
    ];
    const forbiddenPattern =
      /(?:^|[-_./\s])(ad|ads|advert|advertising|banner|werbung|promo|popup)(?:$|[-_./\s])/i;

    for (const file of files) {
      expect(file, `Dateiname "${file}"`).not.toMatch(forbiddenPattern);
    }

    // Alle 16 Tafeln + Komponenten ohne Inline-Styles und ohne werbetypische Attribute.
    const catalog = buildTafelnByFormat(FULL_DATA, {
      pickSeriesIndex: () => 0,
    });
    const allEntries = [...catalog.s, ...catalog.m, ...catalog.l];
    expect(allEntries).toHaveLength(16);

    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <TafelnProvider initialData={FULL_DATA} initialEnabled>
            <TafelToggle />
            <TafelLaufband />
            <TafelMasten />
            {allEntries.map((entry) => (
              <TafelCard key={entry.id} entry={entry} />
            ))}
          </TafelnProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).not.toMatch(/\sstyle=/i);

    for (const attr of ["class", "id", "aria-label", "title"]) {
      const regex = new RegExp(`${attr}="([^"]*)"`, "gi");
      for (const match of html.matchAll(regex)) {
        const value = match[1] ?? "";
        expect(value, `${attr}="${value}"`).not.toMatch(forbiddenPattern);
      }
    }

    // CSS-Prüfung: lokales Open Sans, nur --tafel- Tokens, keine externen URLs, reduced-motion.
    const css = readFileSync(resolve(moduleDir, "tafeln.css"), "utf8");
    expect(css).toContain('font-family: "Open Sans"');
    expect(css).toContain('url("/fonts/opensans-var.woff2")');
    expect(css).not.toMatch(/https?:\/\//i);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");

    const cssClean = css.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const match of cssClean.matchAll(
      /(?:^|[{;\s])(--[a-z0-9-]+)\s*:(?!:)/gi,
    )) {
      const tokenName = match[1] ?? "";
      expect(
        tokenName,
        `Token ${tokenName} muss mit --tafel- beginnen`,
      ).toMatch(/^--tafel-/);
    }

    // Farb-/Effekt-Tokens nicht auf :root definieren (Isolation auf .tafel-world).
    const rootBlockStart = cssClean.indexOf(":root");
    const rootBlockEnd = cssClean.indexOf("}", rootBlockStart);
    const rootBlock = cssClean.slice(rootBlockStart, rootBlockEnd + 1);
    expect(rootBlock).not.toContain("--tafel-glow");
    expect(rootBlock).not.toContain("--tafel-bg");
    expect(rootBlock).not.toContain("--tafel-font");
  });
});
