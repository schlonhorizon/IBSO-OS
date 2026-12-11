// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CapacityResult } from "@ibso/shared";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  describePower,
  POWER_SEGMENTS,
  PowerBalance,
  powerValueText,
} from "./power-gauge";

type Power = CapacityResult["power"];

const STATES = {
  ohneErzeugung: { generatedMw: 0, consumedMw: 0, freeMw: 0 },
  ohneErzeugungMitVerbrauch: { generatedMw: 0, consumedMw: 45, freeMw: -45 },
  ausgeglichen: { generatedMw: 300, consumedMw: 300, freeMw: 0 },
  reserve: { generatedMw: 300, consumedMw: 250, freeMw: 50 },
  unterdeckung: { generatedMw: 200, consumedMw: 250, freeMw: -50 },
} satisfies Record<string, Power>;

function render(power: Power) {
  const html = renderToStaticMarkup(<PowerBalance power={power} />);
  const document = new DOMParser().parseFromString(html, "text/html");
  return { html, document };
}

const kinds = (document: Document) =>
  Array.from(document.querySelectorAll(".werke-power-cell")).map(
    (cell) => cell.getAttribute("data-kind") ?? "",
  );
const count = (list: string[], kind: string) =>
  list.filter((entry) => entry === kind).length;

describe("Stromanzeige: Aufteilung der Segmente", () => {
  it("ohne Erzeugung bleibt die Leiste leer, mit Verbrauch ist sie ganz rot", () => {
    expect(describePower(STATES.ohneErzeugung)).toEqual({
      state: "ohne-erzeugung",
      totalMw: 0,
      consumedCells: 0,
      reserveCells: 0,
      deficitCells: 0,
    });
    const loaded = describePower(STATES.ohneErzeugungMitVerbrauch);
    expect(loaded.state).toBe("ohne-erzeugung");
    expect(loaded.totalMw).toBe(45);
    expect(loaded.deficitCells).toBe(POWER_SEGMENTS);
    expect(loaded.consumedCells).toBe(0);
  });

  it("ausgeglichen füllt die ganze Leiste mit Verbrauch", () => {
    expect(describePower(STATES.ausgeglichen)).toMatchObject({
      state: "ausgeglichen",
      totalMw: 300,
      consumedCells: POWER_SEGMENTS,
      reserveCells: 0,
      deficitCells: 0,
    });
  });

  it("mit Reserve ist die Erzeugung die Breite, der Rest bleibt frei", () => {
    // 250 von 300 MW = 83 % von 20 Segmenten = 17 Segmente
    expect(describePower(STATES.reserve)).toMatchObject({
      state: "reserve",
      totalMw: 300,
      consumedCells: 17,
      reserveCells: 3,
      deficitCells: 0,
    });
    // Winzige Reserve und winziger Verbrauch bleiben sichtbar.
    expect(
      describePower({ generatedMw: 1000, consumedMw: 999, freeMw: 1 }),
    ).toMatchObject({ consumedCells: 19, reserveCells: 1 });
    expect(
      describePower({ generatedMw: 1000, consumedMw: 1, freeMw: 999 }),
    ).toMatchObject({ consumedCells: 1, reserveCells: 19 });
  });

  it("bei Unterdeckung ist der Verbrauch die Breite, der Rest ragt rot heraus", () => {
    // 200 von 250 MW = 80 % = 16 Segmente gedeckt, 4 rot
    expect(describePower(STATES.unterdeckung)).toMatchObject({
      state: "unterdeckung",
      totalMw: 250,
      consumedCells: 16,
      reserveCells: 0,
      deficitCells: 4,
    });
    // Winzige Erzeugung und winzige Fehlmenge bleiben sichtbar.
    expect(
      describePower({ generatedMw: 1, consumedMw: 1000, freeMw: -999 }),
    ).toMatchObject({ consumedCells: 1, deficitCells: 19 });
    expect(
      describePower({ generatedMw: 999, consumedMw: 1000, freeMw: -1 }),
    ).toMatchObject({ consumedCells: 19, deficitCells: 1 });
  });
});

describe("Stromanzeige: Darstellung", () => {
  it.each([
    ["ohneErzeugung", "ohne-erzeugung", "Frei"],
    ["ausgeglichen", "ausgeglichen", "Frei"],
    ["reserve", "reserve", "Frei"],
    ["unterdeckung", "unterdeckung", "Frei (Unterdeckung)"],
  ] as const)(
    "zeigt Zustand %s mit Gruppe, Zahlen und Leiste",
    (key, state, freeLabel) => {
      const power = STATES[key];
      const { html, document } = render(power);

      const group = document.querySelector('[aria-label="Strombilanz"]');
      expect(group?.tagName).toBe("FIELDSET");
      expect(group?.getAttribute("data-power-state")).toBe(state);

      // Die drei Zahlen stehen als Text im Dokument.
      const text = document.body.textContent ?? "";
      expect(text).toContain("Erzeugt");
      expect(text).toContain("Verbraucht");
      expect(text).toContain(freeLabel);
      expect(html).toContain(`${power.generatedMw} MW`);
      expect(html).toContain(`${power.consumedMw} MW`);
      expect(html).toContain(`${power.freeMw} MW`);

      // Die Leiste hat Rolle, Wert und Text.
      const meter = document.querySelector('[role="meter"]');
      expect(meter?.getAttribute("aria-valuenow")).toBe(
        String(power.consumedMw),
      );
      expect(meter?.getAttribute("aria-valuemin")).toBe("0");
      expect(Number(meter?.getAttribute("aria-valuemax"))).toBeGreaterThan(0);
      expect(meter?.getAttribute("aria-valuetext")).toBe(
        powerValueText(power, describePower(power)),
      );
      expect(meter?.getAttribute("data-werke-power-gauge")).toBe(state);
      expect(kinds(document)).toHaveLength(POWER_SEGMENTS);
    },
  );

  it("färbt die Segmente je Zustand und führt die Legende mit", () => {
    const none = kinds(render(STATES.ohneErzeugung).document);
    expect(count(none, "empty")).toBe(POWER_SEGMENTS);

    const balanced = render(STATES.ausgeglichen).document;
    expect(count(kinds(balanced), "consumed")).toBe(POWER_SEGMENTS);
    expect(balanced.querySelectorAll('[data-edge="true"]')).toHaveLength(1);

    const reserve = render(STATES.reserve).document;
    expect(count(kinds(reserve), "consumed")).toBe(17);
    expect(count(kinds(reserve), "reserve")).toBe(3);
    expect(reserve.body.textContent).toContain("Reserve");
    expect(reserve.body.textContent).not.toContain("Fehlmenge");

    const deficit = render(STATES.unterdeckung).document;
    expect(count(kinds(deficit), "consumed")).toBe(16);
    expect(count(kinds(deficit), "deficit")).toBe(4);
    expect(deficit.body.textContent).toContain("Fehlmenge");
    expect(deficit.body.textContent).toContain("Skala 0 bis 250 MW");
  });

  it("rahmt die Tafel nur bei einer Fehlmenge rot und blendet leere Skalen aus", () => {
    const deficit = (power: Power) =>
      render(power)
        .document.querySelector(".werke-power-gauge-panel")
        ?.getAttribute("data-deficit");
    expect(deficit(STATES.unterdeckung)).toBe("true");
    expect(deficit(STATES.ohneErzeugungMitVerbrauch)).toBe("true");
    expect(deficit(STATES.ohneErzeugung)).toBe("false");
    expect(deficit(STATES.reserve)).toBe("false");
    expect(deficit(STATES.ausgeglichen)).toBe("false");
    expect(render(STATES.ohneErzeugung).html).not.toContain("Skala");
  });

  it("färbt nur die Unterdeckung rot", () => {
    expect(render(STATES.unterdeckung).html).toContain("text-danger");
    expect(render(STATES.reserve).html).not.toContain("text-danger");
    expect(render(STATES.ausgeglichen).html).not.toContain("text-danger");
  });

  it("nutzt weder Inline-Styles noch werbetypische Namen", () => {
    for (const power of Object.values(STATES)) {
      const { html } = render(power);
      expect(html).not.toMatch(/\sstyle=/);
      expect(html).not.toMatch(/\b(ads?|advert|banner)\b/i);
    }
  });
});

describe("Stromanzeige: Stylesheet", () => {
  const css = readFileSync(
    resolve(import.meta.dirname, "power-gauge.css"),
    "utf8",
  );

  it("hat keine festen Farben", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla)\(/);
  });

  it("animiert nur transform und opacity", () => {
    const keyframes = css.match(
      /@keyframes[^{]+\{(?:[^{}]*\{[^}]*\})+[^}]*\}/g,
    );
    expect(keyframes).toHaveLength(3);
    for (const block of keyframes ?? []) {
      const properties = [...block.matchAll(/([a-z-]+)\s*:/g)].map(
        (match) => match[1],
      );
      for (const property of properties) {
        expect(["transform", "opacity"]).toContain(property);
      }
    }
  });

  it("schaltet bei reduzierter Bewegung alle Animationen ab", () => {
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion"));
    expect(reduced).toContain("animation: none");
    expect(css.match(/animation:\s*werke-power-/g)).toHaveLength(3);
    for (const selector of [
      ".werke-power-gauge,",
      '.werke-power-cell[data-kind="consumed"]::after',
      '.werke-power-cell[data-kind="deficit"]::after',
    ]) {
      expect(reduced).toContain(selector);
    }
  });
});

describe("Stromanzeige: Hochzählen", () => {
  function mockMotion(reduced: boolean) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: (query: string) => ({
        matches: reduced && query.includes("prefers-reduced-motion"),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
  }

  afterEach(() => {
    vi.useRealTimers();
    // biome-ignore lint/suspicious/noExplicitAny: Test-Aufräumen
    delete (window as any).matchMedia;
  });

  async function mount(power: Power) {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<PowerBalance power={power} />));
    return { host, root };
  }

  it("zählt von 0 zum Endwert; der Endwert bleibt als Text im Dokument", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    mockMotion(false);
    const { host, root } = await mount(STATES.reserve);

    const first = host.querySelector(".werke-power-count");
    expect(first?.getAttribute("data-counting")).toBe("true");
    expect(first?.querySelector(".werke-power-count-live")?.textContent).toBe(
      "0 MW",
    );
    expect(first?.querySelector(".werke-power-count-final")?.textContent).toBe(
      "300 MW",
    );

    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    const middle = Number(
      host
        .querySelector(".werke-power-count-live")
        ?.textContent?.replace(/\D/g, ""),
    );
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(300);

    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(host.querySelector(".werke-power-count-live")).toBeNull();
    expect(
      host.querySelector(".werke-power-count")?.getAttribute("data-counting"),
    ).toBe("false");
    expect(host.textContent).toContain("300 MW");
    await act(async () => root.unmount());
  });

  it("zeigt bei reduzierter Bewegung sofort den Endwert", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    mockMotion(true);
    const { host, root } = await mount(STATES.unterdeckung);
    expect(host.querySelector(".werke-power-count-live")).toBeNull();
    expect(
      host.querySelector(".werke-power-count")?.getAttribute("data-counting"),
    ).toBe("false");
    expect(host.textContent).toContain("250 MW");
    await act(async () => root.unmount());
  });
});
