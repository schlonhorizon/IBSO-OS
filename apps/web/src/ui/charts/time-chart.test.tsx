// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { click, focusIn, hover, mount, unhover } from "./test-utils";
import { TimeChart } from "./time-chart";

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

describe("TimeChart", () => {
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
