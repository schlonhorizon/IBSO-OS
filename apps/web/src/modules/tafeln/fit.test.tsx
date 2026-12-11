// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TafelSlotProvider } from "../../core/tafel-slot";
import { ToastProvider } from "../../ui";
import { ALL_TAFEL_IDS } from "./catalog";
import { TafelPruefstand } from "./components/tafel-pruefstand";
import { FIT_STEPS, fitWords } from "./components/use-fit-words";
import { TafelnProvider } from "./state";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const css = readFileSync(resolve(import.meta.dirname, "tafeln.css"), "utf8");

describe("Wortbrüche in Tafel-Stilen", () => {
  it("nutzt nirgends overflow-wrap: anywhere, break-word oder word-break", () => {
    expect(css).not.toMatch(/overflow-wrap\s*:\s*(anywhere|break-word)/);
    expect(css).not.toMatch(/word-break\s*:/);
    expect(css).not.toMatch(/hyphens\s*:\s*auto/);
  });

  it("definiert für jede Schriftstufe einen Token und eine Regel", () => {
    for (let step = 1; step <= FIT_STEPS; step += 1) {
      expect(css).toMatch(new RegExp(`--tafel-fit-${step}:\\s*0\\.\\d+`));
      expect(css).toMatch(
        new RegExp(
          `\\[data-fit="${step}"\\]\\s*{[^}]*zoom:\\s*var\\(--tafel-fit-${step}\\)`,
        ),
      );
    }
  });
});

describe("Laufband-Tempo", () => {
  it("führt das Tempo als Pixel-pro-Sekunde-Token und leitet die Dauer daraus ab", () => {
    expect(css).toMatch(/--tafel-laufband-speed:\s*\d+px/);
    expect(css).not.toMatch(/--tafel-dur-laufband\b/);
    expect(css).toMatch(
      /\.tafel-laufband__track\s*{[^}]*animation:\s*tafel-laufband-scroll\s+var\(--tafel-laufband-dur,/,
    );
  });

  it("hält bei Hover und Fokus an und steht bei reduzierter Bewegung still", () => {
    expect(css).toMatch(
      /\.tafel-laufband:hover \.tafel-laufband__track,\s*\.tafel-laufband:focus-within \.tafel-laufband__track\s*{[^}]*animation-play-state:\s*paused/,
    );
    const reduced = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(reduced).toContain(".tafel-laufband__track");
    expect(reduced).toMatch(/animation:\s*none/);
  });
});

describe("fitWords", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  /** jsdom hat kein Layout: Breite des Wortes je Stufe wird über scrollWidth nachgestellt. */
  function setup(wordWidth: number, available: number) {
    const root = document.createElement("div");
    root.innerHTML = '<span class="word">SCHLON</span>';
    document.body.appendChild(root);
    const word = root.querySelector<HTMLElement>(".word") as HTMLElement;
    const scales = [1, 0.88, 0.77, 0.67, 0.58, 0.5, 0.43];
    Object.defineProperty(word, "clientWidth", { get: () => available });
    Object.defineProperty(word, "scrollWidth", {
      get: () => {
        const step = Number(word.getAttribute("data-fit") ?? 0);
        return Math.ceil(wordWidth * (scales[step] ?? 1));
      },
    });
    return { root, word };
  }

  it("lässt ein passendes Wort unverändert", () => {
    const { root, word } = setup(100, 120);
    fitWords(root);
    expect(word.hasAttribute("data-fit")).toBe(false);
  });

  it("verkleinert in Stufen, bis das Wort in eine Zeile passt", () => {
    const { root, word } = setup(200, 120);
    fitWords(root);
    expect(word.getAttribute("data-fit")).toBe("4");
    expect(word.scrollWidth).toBeLessThanOrEqual(word.clientWidth);
  });

  it("geht bei sehr langen Wörtern höchstens bis zur letzten Stufe", () => {
    const { root, word } = setup(10_000, 120);
    fitWords(root);
    expect(word.getAttribute("data-fit")).toBe(String(FIT_STEPS));
  });
});

describe("Prüfstand", () => {
  it("zeigt jede feste Tafel und alle drei Info-Formate", () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <MemoryRouter>
              <TafelSlotProvider>
                <TafelnProvider availableRoutes={new Set(["/"])}>
                  <TafelPruefstand />
                </TafelnProvider>
              </TafelSlotProvider>
            </MemoryRouter>
          </ToastProvider>
        </QueryClientProvider>,
      ),
    );
    try {
      for (const id of ALL_TAFEL_IDS) {
        expect(
          container.querySelector(`[data-pruefstand-tafel="${id}"]`),
          id,
        ).not.toBeNull();
      }
      const infoFormats = new Set(
        [
          ...container.querySelectorAll('[data-pruefstand-tafel^="contrib:"]'),
        ].map((el) => el.getAttribute("data-pruefstand-format")),
      );
      expect(infoFormats).toEqual(new Set(["s", "m", "l"]));
      expect(
        container.querySelector(".tafel-pruefstand")?.outerHTML,
      ).not.toContain("style=");
    } finally {
      act(() => root.unmount());
      vi.unstubAllGlobals();
    }
  });
});
