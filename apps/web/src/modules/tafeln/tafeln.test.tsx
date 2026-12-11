// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type ContributedTafel,
  type TafelCustomColor,
  type TafelDataSnapshot,
  tafelCustomColors,
  tafelCustomPatterns,
} from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TafelSlotProvider } from "../../core/tafel-slot";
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
  props: {
    initialData?: TafelDataSnapshot;
    initialEnabled?: boolean;
    initialContributions?: readonly ContributedTafel[];
    availableRoutes?: ReadonlySet<string>;
  } = {},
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
            <TafelSlotProvider>
              <TafelnProvider
                initialData={props.initialData ?? FULL_DATA}
                initialEnabled={props.initialEnabled}
                initialContributions={props.initialContributions}
                availableRoutes={props.availableRoutes}
              >
                <TafelToggle />
                <TafelLaufband />
                <TafelMasten />
                <TafelEinblendung />
              </TafelnProvider>
            </TafelSlotProvider>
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
      expect(toggle?.getAttribute("aria-label")).toBe("Tafeln an/aus");
      expect(toggle?.getAttribute("title")).toBe("Tafeln an/aus");
      expect(toggle?.className).toContain("h-11");
      expect(toggle?.className).toContain("w-11");
      expect(toggle?.outerHTML.toLowerCase()).not.toMatch(
        /\b(ad|ads|advert|banner|werbung)\b/,
      );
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

  it("wechselt S-Plätze auch ohne API-Daten (3 feste S-Tafeln: lkw, drink und flxwdns) und erhält den 2-s-Versatz nach Wiedereinschalten", () => {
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

      // Nach 12 s wechselt left-s auf flxwdns (und flackert), right-s bleibt noch drink.
      act(() => {
        vi.advanceTimersByTime(12_000);
      });
      expect(slotId("left-s")).toBe("flxwdns");
      expect(slotId("right-s")).toBe("drink");
      expect(
        container.querySelector('[data-tafel-slot="left-s"] .tafel__flash'),
      ).not.toBeNull();

      // Nach weiteren 2 s wechselt right-s auf lkw.
      act(() => {
        vi.advanceTimersByTime(2_000);
      });
      expect(slotId("left-s")).toBe("flxwdns");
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

  it("erfüllt WCAG AA (>= 4,5:1) Textkontrast auf allen 29 Tafel-Varianten und Laufband-Chips", () => {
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
    const formLineBg = blendToken(
      getHex("--tafel-bg-form-line"),
      getHex("--tafel-bg-form"),
    );
    const sunnyStripeBg = blendToken(
      getHex("--tafel-pattern-light-strong"),
      getHex("--tafel-bg-sunny"),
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
      // 17.–23. Gag-Tafeln
      [
        "wochenende: Text auf Förderband-Gelb",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-belt"),
      ],
      [
        "flxwdns: Text auf Formularpapier",
        getHex("--tafel-ink-form"),
        getHex("--tafel-bg-form"),
      ],
      [
        "flxwdns: Text auf Formularlinie",
        getHex("--tafel-ink-form"),
        formLineBg,
      ],
      [
        "flxwdns: Stempel auf Formularpapier",
        getHex("--tafel-ink-form-stamp"),
        getHex("--tafel-bg-form"),
      ],
      [
        "strom99: Text auf Warnschild-Gelb",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-warn"),
      ],
      [
        "hohoho: Text auf Nachtblau unten",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-snow"),
      ],
      [
        "hohoho: Text auf Nachtblau oben",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-snow-top"),
      ],
      [
        "fuerdich: Text auf Türkis",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-sunny"),
      ],
      [
        "fuerdich: Text auf Türkis-Streifen",
        getHex("--tafel-ink-dark"),
        sunnyStripeBg,
      ],
      [
        "supervisor: Text auf Aushang-Grau",
        getHex("--tafel-ink-notice"),
        getHex("--tafel-bg-notice"),
      ],
      [
        "supervisor: Kopfzeile",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-notice-band"),
      ],
      [
        "aufzug: Text auf Weiß",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-forbid"),
      ],
      [
        "aufzug: Verbotsrot auf Weiß",
        getHex("--tafel-ink-forbid"),
        getHex("--tafel-bg-forbid"),
      ],
      // 24.–29. Gag-Tafeln Teil 3 (#190)
      [
        "normiert: Text auf Prüfgrün",
        getHex("--tafel-ink-normiert"),
        getHex("--tafel-bg-normiert"),
      ],
      [
        "weihnacht: Text auf Dunkelgrün",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-weihnacht"),
      ],
      [
        "weihnacht: Aka-Zeilen auf Dunkelgrün",
        getHex("--tafel-ink-weihnacht-soft"),
        getHex("--tafel-bg-weihnacht"),
      ],
      [
        "weihnacht: Kopfzeile auf Rotband",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-weihnacht-band"),
      ],
      [
        "kekse: Text auf Zettelpapier",
        getHex("--tafel-ink-kekse"),
        getHex("--tafel-bg-kekse"),
      ],
      [
        "kekse: Text auf Zettellinie",
        getHex("--tafel-ink-kekse"),
        getHex("--tafel-bg-kekse-line"),
      ],
      [
        "gruender: Text auf Orange",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-gruender"),
      ],
      [
        "gruender: Kopfzeile auf Gold",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-gruender-gold"),
      ],
      [
        "galaxie: Text auf Nachtblau unten",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-galaxie"),
      ],
      [
        "galaxie: Text auf Nachtblau oben",
        getHex("--tafel-ink-light"),
        getHex("--tafel-bg-galaxie-top"),
      ],
      [
        "galaxie: Text auf Sternenpunkt",
        getHex("--tafel-ink-light"),
        blendToken(
          getHex("--tafel-bg-galaxie-star"),
          getHex("--tafel-bg-galaxie-top"),
        ),
      ],
      [
        "galaxie: Grünzeile auf Nachtblau unten",
        getHex("--tafel-ink-galaxie-green"),
        getHex("--tafel-bg-galaxie"),
      ],
      [
        "galaxie: Grünzeile auf Nachtblau oben",
        getHex("--tafel-ink-galaxie-green"),
        getHex("--tafel-bg-galaxie-top"),
      ],
      [
        "galaxie: Grünzeile auf Sternenpunkt",
        getHex("--tafel-ink-galaxie-green"),
        blendToken(
          getHex("--tafel-bg-galaxie-star"),
          getHex("--tafel-bg-galaxie-top"),
        ),
      ],
      [
        "muenzhandel: Text auf Münz-Orange",
        getHex("--tafel-ink-dark"),
        getHex("--tafel-bg-muenz"),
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

    // Alle 29 Tafeln + Komponenten ohne Inline-Styles und ohne werbetypische Attribute.
    const catalog = buildTafelnByFormat(FULL_DATA, {
      pickSeriesIndex: () => 0,
    });
    const allEntries = [...catalog.s, ...catalog.m, ...catalog.l];
    expect(allEntries).toHaveLength(29);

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

  it("rendert die sieben Gag-Tafeln mit exaktem Wortlaut, ohne werbetypische Namen und mit Schnee nur über transform/opacity", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    const expected = [
      [
        "wochenende",
        "Förderbänder kennen kein Wochenende. Warum verlangst du dann eins?",
      ],
      ["flxwdns", "Heißt es jetzt FlxwDNS oder DNSFlxw? Niemand weiß!"],
      ["strom99", "Kein Strom? Die Ursache ist zu 99 % FlxwDNS."],
      ["hohoho", "Ho, Ho, Ho"],
      ["fuerdich", "IBSO ist für dich da! Nur solange du arbeitest."],
      [
        "supervisor",
        "Probleme? Wie machen wa's? Bei Fragen an den Supervisor wenden.",
      ],
      [
        "aufzug",
        "Der Spaceelevator darf nicht zu Vergnügungszwecken verwendet werden.",
      ],
    ] as const;
    const forbidden =
      /(?:^|[-_./\s])(ad|ads|advert|advertising|banner|werbung|promo|popup)(?:$|[-_./\s])/i;
    const all = [...catalog.s, ...catalog.m, ...catalog.l];

    for (const [id, text] of expected) {
      const entry = all.find((e) => e.id === id);
      expect(entry, id).toBeDefined();
      if (!entry) {
        continue;
      }
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);
      act(() =>
        root.render(
          <MemoryRouter>
            <QueryClientProvider client={new QueryClient()}>
              <TafelnProvider initialData={EMPTY_TAFEL_DATA} initialEnabled>
                <TafelCard entry={entry} />
              </TafelnProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        ),
      );
      const card = host.querySelector(`[data-tafel-id="${id}"]`);
      expect(card, id).not.toBeNull();
      expect(card?.textContent, id).toContain(text);
      if (id === "supervisor") {
        const lines = [...host.querySelectorAll(".tafel__line")].map(
          (el) => el.textContent,
        );
        expect(lines).toEqual([
          "Probleme?",
          "Wie machen wa's?",
          "Bei Fragen an den Supervisor wenden.",
        ]);
        const icon = host.querySelector(".tafel__icon--question svg");
        expect(icon?.getAttribute("aria-hidden")).toBe("true");
        expect(icon?.innerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb/i);
      }
      expect(host.innerHTML, id).not.toMatch(/\sstyle=/i);
      for (const attr of ["class", "id", "aria-label", "title", "alt"]) {
        for (const match of host.innerHTML.matchAll(
          new RegExp(`${attr}="([^"]*)"`, "gi"),
        )) {
          expect(match[1] ?? "", `${id} ${attr}`).not.toMatch(forbidden);
        }
      }
      expect(host.innerHTML).not.toMatch(
        /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
      );
      act(() => root.unmount());
      host.remove();
    }

    expect(catalog.s.find((e) => e.id === "flxwdns")).toBeDefined();
    const css = readFileSync(
      resolve(import.meta.dirname, "tafeln.css"),
      "utf8",
    );
    const snowKeyframes = css.match(/@keyframes tafel-snowfall \{[\s\S]*?\n\}/);
    expect(snowKeyframes?.[0]).toBeDefined();
    expect(snowKeyframes?.[0]).not.toMatch(
      /\b(top|left|margin|width|height)\s*:/,
    );
  });

  it("zeigt beigesteuerte 24-h-Tafeln (Format S/M/L) und die Rangliste auf den Masten und entfernt abgelaufene Tafeln nach 24 h", () => {
    mockMatchMedia({ wide: true, reducedMotion: false });
    const startMs = Date.parse("2026-12-08T10:00:00.000Z");
    vi.setSystemTime(startMs);

    const contributions: ContributedTafel[] = [
      {
        kind: "custom",
        id: "coins:tafel:11",
        format: "m",
        text: "Baustelle Sektor 4 <script>alert(1)</script>",
        buyerName: "Tom",
        design: { color: "blueprint", pattern: "grid", icon: "rocket" },
        expiresAt: new Date(startMs + 24 * 60 * 60 * 1000).toISOString(),
        href: "/muenztafel",
      },
      {
        kind: "ranking",
        id: "coins:rangliste",
        format: "l",
        kicker: "Münztafel",
        title: "Coin-Rangliste",
        rows: [
          { rank: 1, name: "Grill", value: "180 Coins", slug: "grill" },
          { rank: 2, name: "Tom", value: "90 Coins", slug: "tom" },
        ],
        href: "/muenztafel",
      },
    ];

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container, {
      initialData: EMPTY_TAFEL_DATA,
      initialContributions: contributions,
      availableRoutes: new Set(["/", "/ui", "/muenztafel"]),
    });

    try {
      const mSlot = container.querySelector('[data-tafel-slot="left-m"]');
      expect(mSlot?.textContent).toContain("Baustelle Sektor 4");
      expect(mSlot?.textContent).toContain("Von Tom");
      expect(mSlot?.innerHTML).not.toContain("<script>alert(1)</script>");
      expect(mSlot?.innerHTML).toContain(
        "&lt;script&gt;alert(1)&lt;/script&gt;",
      );
      expect(
        mSlot?.querySelector('[data-tafel-color="blueprint"]'),
      ).not.toBeNull();
      expect(
        mSlot?.querySelector('[data-tafel-pattern="grid"]'),
      ).not.toBeNull();

      const lSlot = container.querySelector('[data-tafel-slot="left-l"]');
      expect(lSlot?.textContent).toContain("Coin-Rangliste");
      const rows = Array.from(
        lSlot?.querySelectorAll(".tafel-ranking__row") ?? [],
      ).map((el) => el.textContent);
      expect(rows).toEqual(["#1Grill180 Coins", "#2Tom90 Coins"]);

      // Simulierte Zeit über die 24 Stunden vorspulen -> 24-h-Tafel verschwindet von selbst
      act(() => {
        vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1_000);
      });

      expect(container.textContent).not.toContain("Baustelle Sektor 4");
      expect(
        container.querySelector('[data-tafel-id="contrib:coins:tafel:11"]'),
      ).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  it("entfernt abgelaufene 24-h-Tafeln auch bei prefers-reduced-motion von selbst", () => {
    mockMatchMedia({ wide: true, reducedMotion: true });
    const startMs = Date.parse("2026-12-08T10:00:00.000Z");
    vi.setSystemTime(startMs);

    const contributions: ContributedTafel[] = [
      {
        kind: "custom",
        id: "coins:tafel:22",
        format: "s",
        text: "Ruhige S-Tafel",
        buyerName: "Tom",
        design: { color: "yellow", pattern: "solid", icon: "bell" },
        expiresAt: new Date(startMs + 60_000).toISOString(),
      },
    ];

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = renderHarness(container, {
      initialData: EMPTY_TAFEL_DATA,
      initialContributions: contributions,
    });

    try {
      expect(container.textContent).toContain("Ruhige S-Tafel");
      act(() => {
        vi.advanceTimersByTime(61_000);
      });
      expect(container.textContent).not.toContain("Ruhige S-Tafel");
    } finally {
      act(() => root.unmount());
    }
  });

  it("erfüllt WCAG AA (>= 4,5:1) für alle 10 gestaltbaren Farbwelten über alle Muster (inkl. Raster-Kreuzungen) und Ranglisten-Tafel", () => {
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

    const customSpec: Record<
      TafelCustomColor,
      { bg: string; ink: string; pattern: string }
    > = {
      orange: {
        bg: "--tafel-bg-orange",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-light-strong",
      },
      neon: {
        bg: "--tafel-bg-neon",
        ink: "--tafel-bg-paper",
        pattern: "--tafel-pattern-light",
      },
      green: {
        bg: "--tafel-bg-green",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-dark",
      },
      yellow: {
        bg: "--tafel-bg-yellow",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-dark",
      },
      blue: {
        bg: "--tafel-bg-accent",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-light-strong",
      },
      blueprint: {
        bg: "--tafel-bg-blueprint",
        ink: "--tafel-ink-light",
        pattern: "--tafel-pattern-light",
      },
      alert: {
        bg: "--tafel-bg-alert",
        ink: "--tafel-ink-light",
        pattern: "--tafel-pattern-dark-strong",
      },
      dusk: {
        bg: "--tafel-bg-dusk",
        ink: "--tafel-ink-light",
        pattern: "--tafel-pattern-light",
      },
      paper: {
        bg: "--tafel-bg-paper",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-dark",
      },
      pink: {
        bg: "--tafel-bg-pink",
        ink: "--tafel-ink-dark",
        pattern: "--tafel-pattern-dark",
      },
    };

    for (const color of tafelCustomColors) {
      const spec = customSpec[color];
      const bgHex = getHex(spec.bg);
      const inkHex = getHex(spec.ink);
      const singleLayerBg = blendToken(getHex(spec.pattern), bgHex);
      const crossLayerBg = blendToken(getHex(spec.pattern), singleLayerBg);

      expect(
        contrastRatio(inkHex, bgHex),
        `custom ${color} solid`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(inkHex, singleLayerBg),
        `custom ${color} single pattern`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(inkHex, crossLayerBg),
        `custom ${color} cross pattern (grid/truss)`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Alle Musterklassen sind in tafeln.css definiert
    for (const pattern of tafelCustomPatterns) {
      expect(css).toContain(`.tafel-pattern--${pattern}::before`);
    }

    // Ranglisten-Zeilen auf Neon-Schwarz
    const rankRowBg = blendToken(
      getHex("--tafel-rank-row-bg"),
      getHex("--tafel-bg-neon"),
    );
    expect(
      contrastRatio(getHex("--tafel-bg-paper"), rankRowBg),
      "rangliste: Name auf Zeile",
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(getHex("--tafel-neon"), rankRowBg),
      "rangliste: Wert/Rang auf Zeile",
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("wahrt strikte Modultrennung: keine Importe zwischen tafeln und coins", () => {
    const tafelnDir = import.meta.dirname;
    const coinsDir = resolve(tafelnDir, "../coins");

    const collectSources = (dir: string): string[] => {
      const result: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) {
          result.push(...collectSources(full));
        } else if (
          /\.(ts|tsx|css)$/.test(entry.name) &&
          !/\.test\./.test(entry.name)
        ) {
          result.push(full);
        }
      }
      return result;
    };

    for (const file of collectSources(tafelnDir)) {
      const content = readFileSync(file, "utf8");
      expect(content, `${file} darf coins nicht importieren`).not.toMatch(
        /from\s+["'][^"']*\/coins(?:\/|["'])/,
      );
    }
    for (const file of collectSources(coinsDir)) {
      const content = readFileSync(file, "utf8");
      expect(content, `${file} darf tafeln nicht importieren`).not.toMatch(
        /from\s+["'][^"']*\/tafeln(?:\/|["'])/,
      );
    }
  });
});

const GAG3_EXPECTED = [
  [
    "normiert",
    "m",
    "NORMPRÜFUNG Bei genormten Gebäuden sagen wir: „Das voll okay!“",
  ],
  [
    "weihnacht",
    "l",
    "WEIHNACHTSANGELEGENHEITEN Für alle weihnachtlichen Angelegenheiten wende dich bitten Grill Grell Groll aka Shmaden Shmugi aka John Mosin aka Madlynn aka oder so aka Ooobeeermaaat Gyeeelll",
  ],
  ["kekse", "m", "KEKSVERLUST Lost some cookies, no worries I've lost10"],
  [
    "gruender",
    "l",
    "EHRENTAFEL Ehre gebührt dem Gründungsmitglied Schlononius Lostius Grillus dem 14. fr fr no cap dem Wahnsinnigen fr und Kannibalen fr no cap fr dem 3.",
  ],
  [
    "galaxie",
    "m",
    "LAGEBERICHT GALAXIE Die ganze Galaxie steht hinter der IBSO außer „die gRüNen“",
  ],
  [
    "muenzhandel",
    "m",
    "IBSO COINS Komm in die Gruppe und trade deine IBSO Coins Coming soon",
  ],
] as const;

describe("Gag-Tafeln Teil 3 (#190)", () => {
  it("rendert jede neue Tafel mit dem Wortlaut Zeichen für Zeichen als zusammenhängenden Text", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    const all = [...catalog.s, ...catalog.m, ...catalog.l];
    const forbidden =
      /(?:^|[-_./\s])(ad|ads|advert|advertising|banner|werbung|promo|popup)(?:$|[-_./\s])/i;

    for (const [id, format, text] of GAG3_EXPECTED) {
      const entry = all.find((e) => e.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.format).toBe(format);
      if (!entry) continue;
      const host = document.createElement("div");
      document.body.appendChild(host);
      const root = createRoot(host);
      act(() =>
        root.render(
          <MemoryRouter>
            <QueryClientProvider client={new QueryClient()}>
              <TafelnProvider initialData={EMPTY_TAFEL_DATA} initialEnabled>
                <TafelCard entry={entry} />
              </TafelnProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        ),
      );
      const card = host.querySelector(`[data-tafel-id="${id}"]`);
      expect(card, id).not.toBeNull();
      expect(card?.textContent, id).toBe(text);
      for (const svg of host.querySelectorAll("svg")) {
        expect(svg.getAttribute("aria-hidden"), id).toBe("true");
      }
      expect(host.innerHTML, id).not.toMatch(/\sstyle=/i);
      expect(host.innerHTML, id).not.toMatch(
        /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
      );
      for (const attr of ["class", "id", "aria-label", "title", "alt"]) {
        for (const match of host.innerHTML.matchAll(
          new RegExp(`${attr}="([^"]*)"`, "gi"),
        )) {
          expect(match[1] ?? "", `${id} ${attr}`).not.toMatch(forbidden);
        }
      }
      act(() => root.unmount());
      host.remove();
    }
  });

  it("zeigt Stechpalme und Stern wieder, ohne feste Farbwerte in den neuen Symbolen", () => {
    const iconsSource = readFileSync(
      resolve(import.meta.dirname, "icons.tsx"),
      "utf8",
    );
    expect(iconsSource).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    const cardSource = readFileSync(
      resolve(import.meta.dirname, "components/tafel-card.tsx"),
      "utf8",
    );
    expect(cardSource).toContain("HollyPictogram");
    expect(cardSource).toContain("StarPictogram");
  });

  it("bewegt die neuen Tafeln nur über transform/opacity und stellt sie bei reduzierter Bewegung ruhig", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "tafeln.css"),
      "utf8",
    );
    for (const name of ["stampin", "wobble", "shine", "coin", "twinkle"]) {
      const block = css.match(
        new RegExp(`@keyframes tafel-${name} \\{[\\s\\S]*?\\n\\}`),
      );
      expect(block?.[0], name).toBeDefined();
      expect(block?.[0], name).not.toMatch(
        /\b(top|left|margin|width|height)\s*:/,
      );
    }
    const reduced = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    for (const cls of [
      ".tafel__icon--normiert",
      ".tafel__icon--kekse",
      ".tafel__icon--gruender",
      ".tafel__icon--muenze",
    ]) {
      expect(reduced, cls).toContain(cls);
    }
  });
});
