// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BarList } from "./bar-list";
import { DonutChart, sectorPath } from "./donut-chart";
import { KpiTile } from "./kpi-tile";
import { ProgressRing } from "./progress-ring";
import { StackedBar } from "./stacked-bar";
import { StepBar } from "./step-bar";
import {
  click,
  focusIn,
  focusOut,
  hover,
  mount,
  stubResizeObserver,
  unhover,
} from "./test-utils";

const mounted: Array<{ unmount: () => void }> = [];
function render(element: Parameters<typeof mount>[0]) {
  const result = mount(element);
  mounted.push(result);
  return result.host;
}
afterEach(() => {
  while (mounted.length) mounted.pop()?.unmount();
});

const players = [
  { id: "a", label: "Anna", value: 60 },
  { id: "b", label: "Ben", value: 30 },
  { id: "none", label: "Ohne Zuordnung", value: 10, tone: "neutral" as const },
];

/** Die schwebende Karte gibt es nur beim Zeigen, nie als feste Zeile im Ruhezustand. */
function tooltipCount(host: HTMLElement) {
  return host.querySelectorAll("[data-chart-tooltip]").length;
}

function tooltipText(host: HTMLElement) {
  return host.querySelector("[data-chart-tooltip]")?.textContent ?? "";
}

describe("Chart-Farben", () => {
  const css = readFileSync(
    resolve(import.meta.dirname, "../../styles/tokens.css"),
    "utf8",
  );
  const chartsCss = readFileSync(
    resolve(import.meta.dirname, "charts.css"),
    "utf8",
  );
  const block = (marker: string) => {
    const start = css.indexOf(marker);
    return css.slice(css.indexOf("{", start), css.indexOf("}", start));
  };
  const colors = (text: string) =>
    [...text.matchAll(/--chart-(?:series-\d|neutral):\s*(#[0-9a-f]{6})/g)].map(
      (match) => match[1] as string,
    );
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // Flächen aus tokens.css und den Skins (Karten und Tafeln).
  const darkSurfaces = ["#16191b", "#293033", "#203d56", "#34464a"];
  const lightSurfaces = ["#ffffff", "#e2e1db", "#f1f8ff", "#d6dfdd"];

  it("hat neun Töne je Modus", () => {
    expect(colors(block(':where([data-theme="dark"])'))).toHaveLength(9);
    expect(colors(block(':where([data-theme="light"])'))).toHaveLength(9);
  });

  it("erreicht in Dunkel und Hell auf allen Flächen mindestens 3:1", () => {
    for (const [marker, surfaces] of [
      [':where([data-theme="dark"])', darkSurfaces],
      [':where([data-theme="light"])', lightSurfaces],
    ] as const) {
      for (const color of colors(block(marker)))
        for (const surface of surfaces)
          expect(contrast(color, surface)).toBeGreaterThanOrEqual(3);
    }
  });

  it("erreicht für Achsenschrift (--text-dim) auf allen Flächen mindestens 4,5:1", () => {
    const dim = (marker: string) =>
      /--text-dim:\s*(#[0-9a-f]{6})/.exec(block(marker))?.[1] as string;
    for (const [marker, surfaces] of [
      [':where([data-theme="dark"])', darkSurfaces],
      [':where([data-theme="light"])', lightSurfaces],
    ] as const)
      for (const surface of surfaces)
        expect(contrast(dim(marker), surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("nutzt in den Diagrammen nur Tokens: keine festen Farbwerte, keine Inline-Styles", () => {
    for (const file of [
      "time-chart.tsx",
      "tooltip.tsx",
      "donut-chart.tsx",
      "bar-list.tsx",
      "stacked-bar.tsx",
      "progress-ring.tsx",
    ]) {
      const source = readFileSync(resolve(import.meta.dirname, file), "utf8");
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source, file).not.toMatch(/\bstyle=/);
    }
  });

  it("schaltet die Aufbau-Animation bei reduzierter Bewegung ab", () => {
    expect(chartsCss).toMatch(
      /prefers-reduced-motion: reduce\)\s*{[^}]*chart-grow-x[^}]*chart-pop[^}]*animation: none/,
    );
  });
});

describe("DonutChart", () => {
  it("zeigt Gesamtzahl, Segmente mit Beschriftung und Kurzfassung", () => {
    const host = render(
      <DonutChart
        title="Gebäude gesamt"
        data={players}
        centerLabel="Gebäude"
        unit="Gebäude"
      />,
    );
    expect(host.querySelector("figure")?.getAttribute("aria-label")).toContain(
      "Gesamt 100 Gebäude. Anna 60",
    );
    expect(host.querySelector("svg text")?.textContent).toBe("100");
    const segments = host.querySelectorAll('svg g[role="button"]');
    expect(segments).toHaveLength(3);
    expect(segments[0]?.getAttribute("aria-label")).toBe("Anna: 60 (60 %)");
  });

  it("zeigt Tooltip bei Hover und Tastaturfokus und hält Klick fest", () => {
    const host = render(
      <DonutChart title="Gebäude" data={players} centerLabel="Gebäude" />,
    );
    const [first, second] = host.querySelectorAll('svg g[role="button"]');
    expect(tooltipCount(host)).toBe(0);
    hover(first as Element);
    expect(tooltipText(host)).toContain("Anna");
    expect(tooltipText(host)).toContain("60 %");
    unhover(first as Element);
    expect(tooltipCount(host)).toBe(0);
    expect(host.textContent).not.toContain("Mit Zeiger");
    focusIn(second as Element);
    expect(tooltipText(host)).toContain("Ben");
    focusOut(second as Element);
    click(first as Element);
    expect(first?.getAttribute("aria-pressed")).toBe("true");
    expect(second?.getAttribute("data-dim")).toBe("true");
  });

  it("schaltet auf die Tabelle um", () => {
    const host = render(
      <DonutChart title="Gebäude" data={players} centerLabel="Gebäude" />,
    );
    expect(host.querySelector("table")).toBeNull();
    const toggle = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Tabelle",
    );
    click(toggle as Element);
    const rows = [...host.querySelectorAll("tbody tr")].map(
      (row) => row.textContent,
    );
    expect(rows).toEqual(["Anna6060 %", "Ben3030 %", "Ohne Zuordnung1010 %"]);
    expect(host.querySelector("svg")).toBeNull();
  });

  it("zeichnet ein einzelnes 100-%-Segment und einen leeren Ring", () => {
    expect(sectorPath(0, Math.PI * 2)).toMatch(/^M[\d. ]+A/);
    const host = render(
      <DonutChart
        title="Leer"
        data={[{ id: "x", label: "X", value: 0 }]}
        centerLabel="Gebäude"
      />,
    );
    expect(host.querySelectorAll('svg g[role="button"]')).toHaveLength(0);
    expect(host.querySelector("figure")?.getAttribute("aria-label")).toContain(
      "Keine Werte",
    );
  });
});

describe("BarList", () => {
  it("zeigt je Zeile Beschriftung und genaue Zahl und reagiert auf Fokus", () => {
    const host = render(
      <BarList title="Bautypen" data={players} unit="Anzahl" />,
    );
    const rows = host.querySelectorAll('li [role="button"]');
    expect(rows).toHaveLength(3);
    expect(rows[1]?.textContent).toContain("Ben30");
    focusIn(rows[1] as Element);
    expect(tooltipText(host)).toContain("Ben");
  });
});

describe("StackedBar", () => {
  const rows = [
    {
      id: "a",
      label: "Anna",
      segments: [
        { id: "wall", label: "Wand", value: 8 },
        { id: "belt", label: "Band", value: 2 },
      ],
    },
    {
      id: "b",
      label: "Ben",
      segments: [{ id: "wall", label: "Wand", value: 5 }],
    },
  ];

  it("teilt eine Skala und hebt eine Serie über die Legende überall hervor", () => {
    const host = render(<StackedBar title="Bautypen" rows={rows} />);
    const segments = host.querySelectorAll('svg g[role="button"]');
    expect(segments).toHaveLength(3);
    const legend = [...host.querySelectorAll("button[aria-pressed]")].find(
      (button) => button.textContent?.startsWith("Band"),
    ) as Element;
    click(legend);
    const dimmed = [...segments].filter(
      (segment) => segment.getAttribute("data-dim") === "true",
    );
    expect(dimmed).toHaveLength(2);
  });

  it("zeichnet Balken mit fester Höhe in gemessener Pixelbreite", () => {
    const resize = stubResizeObserver();
    const host = render(<StackedBar title="Bautypen" rows={rows} />);
    const bars = () =>
      [...host.querySelectorAll("ul > li > svg")].map((svg) => [
        svg.getAttribute("width"),
        svg.getAttribute("height"),
      ]);
    resize(400);
    expect(bars()).toEqual([
      ["400", "26"],
      ["400", "26"],
    ]);
    resize(1200);
    expect(bars()).toEqual([
      ["1200", "26"],
      ["1200", "26"],
    ]);
    vi.unstubAllGlobals();
  });

  it("zeigt Zeile, Serie und Anteil im Tooltip", () => {
    const host = render(<StackedBar title="Bautypen" rows={rows} />);
    expect(tooltipCount(host)).toBe(0);
    hover(host.querySelector('svg g[role="button"]') as Element);
    expect(tooltipText(host)).toContain("Anna · Wand");
    expect(tooltipText(host)).toContain("80 %");
  });
});

describe("ProgressRing, KpiTile, StepBar", () => {
  it("beschreibt den Ring als Fortschrittsanzeige mit Zahlen", () => {
    const host = render(
      <ProgressRing label="Sink-Stufe" value={114} max={200} unit="Stufen" />,
    );
    const ring = host.querySelector('[role="progressbar"]');
    expect(ring?.getAttribute("aria-valuenow")).toBe("114");
    expect(ring?.getAttribute("aria-label")).toContain("114 von 200 Stufen");
    expect(host.textContent).toContain("57 %");
  });

  it("begrenzt Werte über dem Maximum", () => {
    const host = render(<ProgressRing label="X" value={500} max={100} />);
    expect(
      host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
    ).toBe("100");
  });

  it("zeigt Kennzahl mit Fortschritt als Zahl und Balken", () => {
    const host = render(
      <KpiTile
        label="Meilensteine"
        value="30"
        progress={{ value: 30, max: 42 }}
      />,
    );
    expect(host.textContent).toContain("Meilensteine");
    expect(host.textContent).toContain("30 von 42");
    expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it("markiert erreichte und offene Stufen auch als Text", () => {
    const host = render(
      <StepBar
        label="Phase"
        reached={2}
        steps={[1, 2, 3].map((n) => ({ id: String(n), label: String(n) }))}
      />,
    );
    expect(host.textContent).toContain("2 von 3 erreicht");
    expect(host.querySelectorAll(".sr-only")[2]?.textContent).toBe("3: offen");
  });
});
