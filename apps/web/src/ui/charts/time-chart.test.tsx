// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  click,
  focusIn,
  hover,
  mount,
  stubResizeObserver,
  unhover,
} from "./test-utils";
import { TIME_CHART_HEIGHT, TimeChart } from "./time-chart";

const mounted: Array<{ unmount: () => void }> = [];
function render(element: Parameters<typeof mount>[0]) {
  const result = mount(element);
  mounted.push(result);
  return result.host;
}
afterEach(() => {
  while (mounted.length) mounted.pop()?.unmount();
});

const points = [
  { id: 1, label: "01.12.2026", time: Date.UTC(2026, 11, 1) },
  { id: 2, label: "05.12.2026", time: Date.UTC(2026, 11, 5) },
  { id: 3, label: "06.12.2026", time: Date.UTC(2026, 11, 6) },
];
const series = [
  { id: "a", label: "Anna", values: [10, 30, 25] },
  { id: "b", label: "Ben", values: [5, 5, 9] },
];

const texts = (host: Element, axis: string, tick: string) =>
  [
    ...host.querySelectorAll(
      `g[data-axis="${axis}"] text[data-tick="${tick}"]`,
    ),
  ].map((node) => node.textContent ?? "");

describe("TimeChart", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("zeigt Messpunkte als Knöpfe mit Datum und Änderung, Rückgang markiert", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} stacked />,
    );
    const buttons = [...host.querySelectorAll('svg g[role="button"]')];
    expect(buttons).toHaveLength(3);
    expect(buttons[1]?.getAttribute("aria-label")).toContain("05.12.2026: 35");
    expect(buttons[1]?.getAttribute("aria-label")).toContain("+20");
    expect(buttons[2]?.getAttribute("aria-label")).toContain("−1");
    expect(buttons[2]?.getAttribute("aria-label")).toContain("gesunken");
  });

  it("zeichnet ohne Messung mit festem Rückfallwert und gemeinsamer Höhe", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} />,
    );
    const svg = host.querySelector("svg") as SVGElement;
    expect(svg.getAttribute("width")).toBe("640");
    expect(svg.getAttribute("height")).toBe(String(TIME_CHART_HEIGHT));
    expect(TIME_CHART_HEIGHT).toBeGreaterThanOrEqual(180);
    expect(TIME_CHART_HEIGHT).toBeLessThanOrEqual(220);
    expect(svg.getAttribute("viewBox")).toBe(`0 0 640 ${TIME_CHART_HEIGHT}`);
  });

  it("zeichnet nach der Messung in Pixeln; Punkte und Linien bleiben gleich groß", () => {
    const resize = stubResizeObserver();
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} />,
    );
    const sizes = () => {
      const svg = host.querySelector("svg") as SVGElement;
      return {
        width: svg.getAttribute("width"),
        height: svg.getAttribute("height"),
        radius: [...host.querySelectorAll("circle")].map((c) =>
          c.getAttribute("r"),
        ),
        stroke: [...host.querySelectorAll("circle")].map((c) =>
          c.getAttribute("stroke-width"),
        ),
        line: host
          .querySelector('svg path[stroke-linejoin="round"]')
          ?.getAttribute("stroke-width"),
      };
    };
    resize(320);
    const narrow = sizes();
    resize(1100);
    const wide = sizes();
    expect(narrow.width).toBe("320");
    expect(wide.width).toBe("1100");
    expect(wide.height).toBe(narrow.height);
    expect(new Set(narrow.radius)).toEqual(new Set(["4"]));
    expect(wide.radius).toEqual(narrow.radius);
    expect(wide.stroke).toEqual(narrow.stroke);
    expect(new Set(wide.stroke)).toEqual(new Set(["2"]));
    expect(narrow.line).toBe("2");
    expect(wide.line).toBe("2");
  });

  it("beschriftet die Y-Achse mit runden Zahlen und der Einheit", () => {
    const host = render(
      <TimeChart
        title="Verlauf"
        points={points}
        series={[{ id: "a", label: "Anna", values: [4000, 22_000, 42_029] }]}
        unit="Gebäude"
      />,
    );
    expect(texts(host, "y", "y")).toEqual(["0", "20.000", "40.000", "60.000"]);
    expect(host.querySelector('g[data-axis="y"]')?.textContent).toContain(
      "Gebäude",
    );
    expect(host.querySelector("figure")?.textContent).not.toContain("0 bis");
  });

  it("beschriftet die X-Achse mit 4 bis 6 Datumsmarken und Teilstrichen", () => {
    const host = render(
      <TimeChart
        title="Verlauf"
        points={[
          { id: 1, label: "a", time: new Date(2026, 11, 1, 18).getTime() },
          { id: 2, label: "b", time: new Date(2026, 11, 4, 9).getTime() },
          { id: 3, label: "c", time: new Date(2026, 11, 7, 20).getTime() },
        ]}
        series={series}
      />,
    );
    const labels = texts(host, "x", "x");
    expect(labels).toEqual([
      "02.12.",
      "03.12.",
      "04.12.",
      "05.12.",
      "06.12.",
      "07.12.",
    ]);
    expect(host.querySelectorAll('g[data-axis="x"] line')).toHaveLength(6);
  });

  it("zeigt bei Zeiträumen unter zwei Tagen die Uhrzeit in der Marke", () => {
    const base = new Date(2026, 11, 5, 8, 30).getTime();
    const host = render(
      <TimeChart
        title="Verlauf"
        points={[
          { id: 1, label: "a", time: base },
          { id: 2, label: "b", time: base + 13 * 3_600_000 },
        ]}
        series={series}
      />,
    );
    const labels = texts(host, "x", "x");
    expect(labels).toContain("05.12.");
    expect(labels.some((label) => /^\d\d:\d\d$/.test(label))).toBe(true);
  });

  it("nutzt für Achsenschrift 12 px (text-xs), Mono, tabellarisch, ohne Inline-Styles", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} />,
    );
    for (const axis of host.querySelectorAll("g[data-axis]")) {
      expect(axis.getAttribute("class")).toContain("text-xs");
      expect(axis.getAttribute("class")).toContain("font-mono");
      expect(axis.getAttribute("class")).toContain("tabular-nums");
    }
    expect(host.querySelector("svg [style]")).toBeNull();
  });

  it("zeigt keine Phasen-/Tier-Marker und keine Wechsel-Liste", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} />,
    );
    expect(host.querySelector('[aria-label="Wechsel"]')).toBeNull();
    expect(host.querySelector("[stroke-dasharray='3 3']")).toBeNull();
  });

  it("hat im Ruhezustand keine Hinweiszeile und zeigt die Karte schwebend im Diagramm", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} stacked />,
    );
    expect(host.querySelector("[data-chart-tooltip]")).toBeNull();
    expect(host.textContent).not.toContain("Mit Zeiger");
    const before = host.querySelector("figure")?.getBoundingClientRect();
    const buttons = host.querySelectorAll('svg g[role="button"]');
    hover(buttons[1] as Element);
    const card = host.querySelector("[data-chart-tooltip]");
    expect(card?.closest("svg")).not.toBeNull();
    expect(card?.closest("foreignObject")).not.toBeNull();
    expect(card?.getAttribute("aria-hidden")).toBe("true");
    expect(card?.textContent).toContain("Anna 30");
    expect(card?.textContent).toContain("Gesamt 35");
    expect(host.querySelector("figure")?.getBoundingClientRect()).toEqual(
      before,
    );
    unhover(buttons[1] as Element);
    expect(host.querySelector("[data-chart-tooltip]")).toBeNull();
  });

  it("zeigt Tooltip bei Hover und Fokus", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} stacked />,
    );
    const buttons = host.querySelectorAll('svg g[role="button"]');
    hover(buttons[2] as Element);
    expect(host.querySelector("[data-chart-tooltip]")?.textContent).toContain(
      "gesunken",
    );
    unhover(buttons[2] as Element);
    focusIn(buttons[1] as Element);
    expect(host.querySelector("[data-chart-tooltip]")?.textContent).toContain(
      "05.12.2026",
    );
  });

  it("wählt per Klick den Stand", () => {
    const onSelect = vi.fn();
    const host = render(
      <TimeChart
        title="Verlauf"
        points={points}
        series={series}
        onSelect={onSelect}
      />,
    );
    click(host.querySelectorAll('svg g[role="button"]')[1] as Element);
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("bietet dieselben Zahlen als Tabelle", () => {
    const host = render(
      <TimeChart title="Verlauf" points={points} series={series} stacked />,
    );
    click(host.querySelectorAll('button[role="radio"]')[1] as Element);
    const rows = [...host.querySelectorAll("tbody tr")].map(
      (row) => row.textContent,
    );
    expect(rows).toHaveLength(3);
    expect(rows[2]).toContain("−1 ▼");
  });
});
