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
import { EMPTY_TAFEL_DATA } from "./api";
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

function parseTafelWorldVars(css: string): Record<string, string> {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const start = clean.indexOf(".tafel-world {");
  if (start === -1) {
    throw new Error("Block .tafel-world nicht in tafeln.css gefunden.");
  }
  const openBrace = clean.indexOf("{", start);
  const closeBrace = clean.indexOf("}", openBrace);
  const block = clean.slice(openBrace + 1, closeBrace);
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/(--tafel-[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const [, name, value] = match;
    if (name && value) {
      vars[name] = value.trim();
    }
  }
  return vars;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) {
    throw new Error(`Erwarte 6-stelligen Hex-Farbwert, erhalten: "${hex}"`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function blendHex(fgHex: string, alpha: number, bgHex: string): string {
  const f = hexToRgb(fgHex);
  const b = hexToRgb(bgHex);
  return `#${[0, 1, 2]
    .map((idx) =>
      Math.round((f[idx] ?? 0) * alpha + (b[idx] ?? 0) * (1 - alpha))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function parseRgbAlpha(value: string): { hex: string; alpha: number } {
  const match = value
    .trim()
    .match(/^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/\s*([0-9.]+)\s*\)$/i);
  if (!match) {
    throw new Error(`Erwarte rgb(r g b / a) Token, erhalten: "${value}"`);
  }
  const r = Number.parseInt(match[1] ?? "0", 10);
  const g = Number.parseInt(match[2] ?? "0", 10);
  const b = Number.parseInt(match[3] ?? "0", 10);
  const alpha = Number.parseFloat(match[4] ?? "1");
  const hex = `#${[r, g, b]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
  return { hex, alpha };
}

function blendToken(tokenValue: string, bgHex: string): string {
  const { hex, alpha } = parseRgbAlpha(tokenValue);
  return blendHex(hex, alpha, bgHex);
}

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

  it("wechselt S-Plätze auch ohne API-Daten (nur 2 S-Tafeln: lkw und drink) und erhält den 2-s-Versatz nach Wiedereinschalten", () => {
    mockMatchMedia({ wide: true, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container, { initialData: EMPTY_TAFEL_DATA });

    try {
      const slotId = (slot: string) =>
        container
          .querySelector(`[data-tafel-slot="${slot}"] [data-tafel-id]`)
          ?.getAttribute("data-tafel-id");

      expect(slotId("left-s")).toBe("lkw");
      expect(slotId("right-s")).toBe("drink");

      // Nach 12 s wechselt left-s auf drink (und flackert), right-s bleibt noch drink.
      act(() => {
        vi.advanceTimersByTime(12_000);
      });
      expect(slotId("left-s")).toBe("drink");
      expect(slotId("right-s")).toBe("drink");
      expect(
        container.querySelector('[data-tafel-slot="left-s"] .tafel__flash'),
      ).not.toBeNull();

      // Nach weiteren 2 s wechselt right-s auf lkw.
      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(slotId("left-s")).toBe("drink");
      expect(slotId("right-s")).toBe("lkw");

      // Ausschalten, 30 s warten (alle alten Fälligkeiten abgelaufen), wieder einschalten.
      const toggle = container.querySelector(
        ".tafel-toggle",
      ) as HTMLButtonElement;
      act(() => {
        toggle.click();
      });
      expect(container.querySelector(".tafel-mast--left")).toBeNull();

      act(() => {
        vi.advanceTimersByTime(30_000);
      });

      act(() => {
        toggle.click();
      });
      expect(container.querySelector(".tafel-mast--left")).not.toBeNull();

      const resumedLeftS = slotId("left-s");
      const resumedRightS = slotId("right-s");
      const resumedLeftL = slotId("left-l");

      // Unmittelbar nach Wiedereinschalten dürfen nicht alle überfälligen Plätze am selben Tick wechseln.
      act(() => {
        vi.advanceTimersByTime(1_000);
      });
      expect(slotId("left-s")).toBe(resumedLeftS);
      expect(slotId("right-s")).toBe(resumedRightS);
      expect(slotId("left-l")).toBe(resumedLeftL);

      // Erst nach 12 s ab Wiedereinschalten wechselt left-s; right-s und left-l bleiben versetzt.
      act(() => {
        vi.advanceTimersByTime(11_000);
      });
      expect(slotId("left-s")).not.toBe(resumedLeftS);
      expect(slotId("right-s")).toBe(resumedRightS);
      expect(slotId("left-l")).toBe(resumedLeftL);

      // Nach weiteren 2 s wechselt right-s; left-l erst weitere 2 s später.
      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(slotId("right-s")).not.toBe(resumedRightS);
      expect(slotId("left-l")).toBe(resumedLeftL);

      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(slotId("left-l")).not.toBe(resumedLeftL);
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

  it("zeigt auf schmalen Fenstern das Pop-up über ui/Dialog höchstens einmal pro Besuch mit zwei Schließen-Knöpfen", () => {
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
      expect(panel?.className).toContain("overflow-y-auto");
      expect(panel?.className).toContain("max-h-[88vh]");
      expect(sessionStorage.getItem(TAFELN_VISIT_MODAL_KEY)).toBe("1");

      // 44-px-Schließknopf aus ui/Dialog vorhanden.
      const dialogCloseIcon = document.body.querySelector(
        'button[aria-label="Dialog schließen"]',
      );
      expect(dialogCloseIcon).not.toBeNull();
      expect(dialogCloseIcon?.className).toContain("h-11");
      expect(dialogCloseIcon?.className).toContain("w-11");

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

  it("überlagert geöffnete Dialoge nicht und verschiebt die Einblendung bei laufender Interaktion", () => {
    mockMatchMedia({ wide: false, reducedMotion: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    const foreignDialog = document.createElement("div");
    foreignDialog.setAttribute("role", "dialog");
    document.body.appendChild(foreignDialog);
    const root = renderHarness(container);

    try {
      // Solange ein anderer Dialog offen ist, darf die Einblendung nicht darüber aufgehen.
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS + 100);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();
      expect(sessionStorage.getItem(TAFELN_VISIT_MODAL_KEY)).toBeNull();

      // Nach Schließen des fremden Dialogs verschiebt eine Interaktion den Zeitpunkt erneut.
      foreignDialog.remove();
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS - 500);
        window.dispatchEvent(new Event("pointerdown"));
      });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).toBeNull();

      // Erst nach einer ruhigen Pause erscheint die Einblendung.
      act(() => {
        vi.advanceTimersByTime(EINBLENDUNG_DELAY_MS);
      });
      expect(
        document.body.querySelector(".tafel-einblendung__panel"),
      ).not.toBeNull();
    } finally {
      foreignDialog.remove();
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

  it("rendert „Förderband-Spaghetti“ und „Heute schon genormt?“ vor #5 ohne tote 404-Links und aktiviert sie bei verfügbaren Routen", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    const spaghetti = catalog.l.find((e) => e.id === "spaghetti");
    const stempel = catalog.l.find((e) => e.id === "stempel");
    expect(spaghetti).toBeDefined();
    expect(stempel).toBeDefined();

    const client = new QueryClient();
    const htmlWithoutRoutes = renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <TafelnProvider initialData={EMPTY_TAFEL_DATA} initialEnabled>
            {spaghetti && <TafelCard entry={spaghetti} />}
            {stempel && <TafelCard entry={stempel} />}
            <TafelLaufband />
          </TafelnProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(htmlWithoutRoutes).toContain("Förderband-Spaghetti?");
    expect(htmlWithoutRoutes).toContain("Heute schon genormt?");
    expect(htmlWithoutRoutes).not.toContain('href="/verzeichnis"');
    expect(htmlWithoutRoutes).not.toContain('href="/neu"');

    const htmlWithRoutes = renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <TafelnProvider
            initialData={EMPTY_TAFEL_DATA}
            initialEnabled
            availableRoutes={new Set(["/", "/ui", "/verzeichnis", "/neu"])}
          >
            <TafelLaufband />
          </TafelnProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(htmlWithRoutes).toContain('href="/verzeichnis"');
    expect(htmlWithRoutes).toContain('href="/neu"');
  });

  it("rendert für eine leere Daten-Tafel in TafelCard einen Spruch gleicher Größe statt einer schwarzen Fläche", () => {
    const client = new QueryClient();
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <TafelnProvider initialData={EMPTY_TAFEL_DATA} initialEnabled>
            <TafelCard
              entry={{
                id: "fresh",
                format: "s",
                tone: "neon",
                isData: true,
                ibsoId: "",
                title: "",
                copyText: "",
              }}
            />
            <TafelCard
              entry={{
                id: "mdm",
                format: "m",
                tone: "orange",
                isData: true,
                employee: { name: "", count: 0, slug: "", photo: "" },
              }}
            />
          </TafelnProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).not.toContain('data-tafel-id="fresh"');
    expect(html).not.toContain('data-tafel-id="mdm"');
    expect(html).toContain('data-tafel-id="lkw"');
    expect(html).toContain('data-tafel-id="beton"');
  });

  it("erfüllt WCAG AA (>= 4,5:1) Textkontrast auf allen 16 Tafel-Varianten und Laufband-Chips", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "tafeln.css"),
      "utf8",
    );
    const vars = parseTafelWorldVars(css);
    const getHex = (token: string) => {
      const value = vars[token];
      if (!value) {
        throw new Error(`Token ${token} fehlt in .tafel-world`);
      }
      return value;
    };

    const neonScanlineBg = blendToken(
      getHex("--tafel-scanline"),
      getHex("--tafel-bg-neon"),
    );
    const paperStripeBg = blendToken(
      getHex("--tafel-stripe-dark"),
      getHex("--tafel-bg-paper"),
    );
    const dotsSpeckBg = blendToken(
      getHex("--tafel-bg-dots-speck"),
      getHex("--tafel-bg-dots"),
    );
    const blueprintGridLineBg = blendToken(
      getHex("--tafel-bg-blueprint-grid"),
      getHex("--tafel-bg-blueprint"),
    );
    const blueprintGridCrossBg = blendToken(
      getHex("--tafel-bg-blueprint-grid"),
      blueprintGridLineBg,
    );
    const alertStripeBg = blendToken(
      getHex("--tafel-bg-alert-stripe"),
      getHex("--tafel-bg-alert"),
    );
    const stampStripeBg = blendToken(
      getHex("--tafel-stripe-dark"),
      getHex("--tafel-bg-stamp"),
    );

    // Alle 16 Tafel-Varianten inkl. sekundärer Text-, Kicker-, ID-, Neon- und Musterfarben.
    const pairs: ReadonlyArray<readonly [string, string, string]> = [
      // 1. lkw (green) + truck iconbox
      [
        "lkw: Text auf Grün",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-green"),
      ],
      [
        "lkw: LKW-Icon auf Weiß",
        getHex("--tafel-ink-truck"),
        getHex("--tafel-ink-light"),
      ],
      // 2. drink (yellow)
      [
        "drink: Text auf Gelb",
        getHex("--tafel-ink-yellow"),
        getHex("--tafel-bg-yellow"),
      ],
      // 3. fresh (neon + Scanline-Overlay)
      [
        "fresh: Text auf Neon-Schwarz",
        getHex("--tafel-bg-paper"),
        getHex("--tafel-bg-neon"),
      ],
      [
        "fresh: Text auf Neon-Scanline",
        getHex("--tafel-bg-paper"),
        neonScanlineBg,
      ],
      [
        "fresh: ID/Kicker auf Neon-Schwarz",
        getHex("--tafel-orange"),
        getHex("--tafel-bg-neon"),
      ],
      [
        "fresh: ID/Kicker auf Neon-Scanline",
        getHex("--tafel-orange"),
        neonScanlineBg,
      ],
      // 4. emptygroup (paper + dunkler Streifen)
      [
        "emptygroup: Text auf Papier",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-paper"),
      ],
      [
        "emptygroup: Text auf Papier-Streifen",
        getHex("--tafel-ink-dark"),
        paperStripeBg,
      ],
      [
        "emptygroup: ID auf Papier",
        getHex("--tafel-ink-paper"),
        getHex("--tafel-bg-paper"),
      ],
      [
        "emptygroup: ID auf Papier-Streifen",
        getHex("--tafel-ink-paper"),
        paperStripeBg,
      ],
      // 5. mdm (orange)
      [
        "mdm: Text auf Orange",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-orange"),
      ],
      // 6. gin (pink + pink-alt Karo)
      [
        "gin: Text auf Pink hell",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-pink"),
      ],
      [
        "gin: Text auf Pink dunkel",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-pink-alt"),
      ],
      // 7. beton (blue)
      [
        "beton: Text auf Beton-Blau",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-blue"),
      ],
      // 8. zukunft (gradient – alle 3 Verlaufspunkte)
      [
        "zukunft: Text auf Verlauf-Basis",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-gradient-base"),
      ],
      [
        "zukunft: Text auf Verlauf-Start",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-gradient-start"),
      ],
      [
        "zukunft: Text auf Verlauf-Ende",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-gradient-end"),
      ],
      // 9. effizient (sky)
      [
        "effizient: Text auf Himmelblau",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-sky"),
      ],
      // 10. frei (accent)
      [
        "frei: Text auf Akzent-Blau",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-accent"),
      ],
      // 11. steel (stripes – beide Streifenfarben)
      [
        "steel: Text auf Streifen hell",
        getHex("--tafel-ink-steel"),
        getHex("--tafel-bg-stripes"),
      ],
      [
        "steel: Text auf Streifen dunkel",
        getHex("--tafel-ink-steel"),
        getHex("--tafel-bg-stripes-alt"),
      ],
      // 12. arbeit (dots + Rasterpunkt)
      [
        "arbeit: Claim auf Punkte-Gelb",
        getHex("--tafel-ink-claim"),
        getHex("--tafel-bg-dots"),
      ],
      [
        "arbeit: Claim auf Punkte-Sprenkel",
        getHex("--tafel-ink-claim"),
        dotsSpeckBg,
      ],
      // 13. spaghetti (blueprint + Rasterlinie + Raster-Kreuzung)
      [
        "spaghetti: Text auf Blueprint",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-blueprint"),
      ],
      [
        "spaghetti: Text auf Blueprint-Rasterlinie",
        getHex("--tafel-ink-light"),
        blueprintGridLineBg,
      ],
      [
        "spaghetti: Text auf Blueprint-Kreuzung",
        getHex("--tafel-ink-light"),
        blueprintGridCrossBg,
      ],
      [
        "spaghetti: Neon-Text auf Blueprint",
        getHex("--tafel-neon"),
        getHex("--tafel-bg-blueprint"),
      ],
      [
        "spaghetti: Neon-Text auf Blueprint-Rasterlinie",
        getHex("--tafel-neon"),
        blueprintGridLineBg,
      ],
      [
        "spaghetti: Neon-Text auf Blueprint-Kreuzung",
        getHex("--tafel-neon"),
        blueprintGridCrossBg,
      ],
      [
        "spaghetti: Kicker auf Blueprint",
        getHex("--tafel-ink-blueprint-kicker"),
        getHex("--tafel-bg-blueprint"),
      ],
      [
        "spaghetti: Kicker auf Blueprint-Rasterlinie",
        getHex("--tafel-ink-blueprint-kicker"),
        blueprintGridLineBg,
      ],
      [
        "spaghetti: Kicker auf Blueprint-Kreuzung",
        getHex("--tafel-ink-blueprint-kicker"),
        blueprintGridCrossBg,
      ],
      // 14. meldung (alert + Warnstreifen-Overlay)
      [
        "meldung: Text auf Alarm-Rot",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-alert"),
      ],
      [
        "meldung: Text auf Alarm-Warnstreifen",
        getHex("--tafel-ink-light"),
        alertStripeBg,
      ],
      [
        "meldung: Laufband-Chip",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-alert-chip"),
      ],
      // 15. stempel (stamp + dunkler Streifen)
      [
        "stempel: Text auf Stempel-Papier",
        getHex("--tafel-ink-stamp"),
        getHex("--tafel-bg-stamp"),
      ],
      [
        "stempel: Text auf Stempel-Streifen",
        getHex("--tafel-ink-stamp"),
        stampStripeBg,
      ],
      [
        "stempel: Kicker auf Stempel-Papier",
        getHex("--tafel-ink-stamp-kicker"),
        getHex("--tafel-bg-stamp"),
      ],
      [
        "stempel: Kicker auf Stempel-Streifen",
        getHex("--tafel-ink-stamp-kicker"),
        stampStripeBg,
      ],
      // 16. ueberstunden (dusk – beide Verlaufspunkte)
      [
        "ueberstunden: Text auf Dusk dunkel",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-dusk"),
      ],
      [
        "ueberstunden: Text auf Dusk hell",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-dusk-top"),
      ],
      [
        "ueberstunden: Neon-Text auf Dusk dunkel",
        getHex("--tafel-neon"),
        getHex("--tafel-bg-dusk"),
      ],
      [
        "ueberstunden: Neon-Text auf Dusk hell",
        getHex("--tafel-neon"),
        getHex("--tafel-bg-dusk-top"),
      ],
      // Laufband-Kicker & Einblendung-Titel
      [
        "laufband: Kicker auf Dunkel",
        getHex("--tafel-neon"),
        getHex("--tafel-ink-dark"),
      ],
      [
        "einblendung: Titel auf Maststahl",
        getHex("--tafel-neon"),
        getHex("--tafel-mast-steel"),
      ],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} (${fg} auf ${bg})`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("verwendet keine werbetypischen Namen, keine Inline-Styles, nur --tafel-Tokens, ui/Dialog und blendet statisches Laufband am Desktop aus", () => {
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

    // Keine festen Hex-Farbwerte in icons.tsx und kein Importzyklus zu modules.ts in catalog.ts.
    const iconsSource = readFileSync(resolve(moduleDir, "icons.tsx"), "utf8");
    expect(iconsSource).not.toMatch(/#[0-9a-f]{3,8}\b/i);

    const catalogSource = readFileSync(
      resolve(moduleDir, "catalog.ts"),
      "utf8",
    );
    expect(catalogSource).not.toMatch(/from\s+["']\.\.\/\.\.\/modules["']/);

    // Einblendung nutzt gemeinsamen Dialog und Button aus ui/ statt direktem Radix-Import.
    const einblendungSource = readFileSync(
      resolve(moduleDir, "components/tafel-einblendung.tsx"),
      "utf8",
    );
    expect(einblendungSource).not.toContain('from "radix-ui"');
    expect(einblendungSource).not.toContain("@radix-ui/");
    expect(einblendungSource).toContain('from "../../../ui"');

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

    // Keine festen padding: 14px, brightness(...) oder direkte Zeitangaben außerhalb der Token-Definitionen.
    const afterWorld = cssClean.slice(
      cssClean.indexOf("}", cssClean.indexOf(".tafel-world {")) + 1,
    );
    expect(afterWorld).not.toMatch(/brightness\(/i);
    expect(afterWorld).not.toMatch(/padding\s*:\s*14px/i);
    expect(afterWorld).not.toMatch(
      /(?:animation|transition)[^:]*:[^;]*\b-?\d+(?:\.\d+)?m?s\b/i,
    );

    // Desktop-Media-Query für Laufband kommt nach .tafel-laufband--static und blendet es aus.
    const staticRuleIdx = cssClean.indexOf(".tafel-laufband--static {");
    const desktopHideIdx = cssClean.indexOf(
      ".tafel-laufband.tafel-laufband--static",
      staticRuleIdx,
    );
    expect(staticRuleIdx).toBeGreaterThan(-1);
    expect(desktopHideIdx).toBeGreaterThan(staticRuleIdx);
    const desktopMediaIdx = cssClean.lastIndexOf(
      "@media (min-width: 1600px) and (min-height: 800px)",
    );
    expect(desktopMediaIdx).toBeGreaterThan(staticRuleIdx);
    expect(cssClean.slice(desktopMediaIdx, desktopMediaIdx + 140)).toContain(
      "display: none",
    );
  });
});
