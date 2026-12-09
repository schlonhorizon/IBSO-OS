// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { BuildingsTab } from "./buildings-tab";
import { CollectTab } from "./collect-tab";
import { stats } from "./fixture";
import { SearchTable } from "./search-table";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const hosts: HTMLElement[] = [];
const roots: Root[] = [];
function render(element: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(element));
  return host;
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  for (const host of hosts.splice(0)) host.remove();
});

const group = (host: HTMLElement, title: string) =>
  [...host.querySelectorAll("figure")].find((el) =>
    el.getAttribute("aria-label")?.startsWith(`${title}.`),
  );

describe("Tab Bauwerke", () => {
  it("zeigt den Ring Gebäude gesamt mit Spielern und neutralem Segment ohne Zuordnung", () => {
    const host = render(<BuildingsTab stats={stats} />);
    const ring = group(host, "Gebäude gesamt");
    expect(ring).toBeDefined();
    const labels = [
      ...(ring?.querySelectorAll('svg g[role="button"]') ?? []),
    ].map((el) => el.getAttribute("aria-label"));
    expect(labels).toEqual([
      "Spieler A: 2.400 (46,2 %)",
      expect.stringContaining("Spieler B: 1.500"),
      expect.stringContaining("Spieler C: 800"),
      expect.stringContaining("ohne Zuordnung: 500"),
    ]);
    // Mitte: Gesamtzahl 5.200 (Spieler D hat 0 und erscheint nur in Legende und Tabelle).
    expect(ring?.querySelector("svg text")?.textContent).toBe("5.200");
    expect(ring?.textContent).toContain("Spieler D");
  });

  it("enthält die geforderten Diagramme", () => {
    const host = render(<BuildingsTab stats={stats} />);
    for (const title of [
      "Häufigste Bautypen",
      "Gebaut gegen abgerissen",
      "Maschinen je Typ",
      "Stromerzeuger je Typ",
      "Fahrzeuge je Typ",
    ])
      expect(group(host, title), title).toBeDefined();
  });
});

describe("Tab Sammeln und Kampf", () => {
  it("zeigt Sammelobjekte als Kacheln mit Fortschritt und Kills als Balken", () => {
    const host = render(<CollectTab stats={stats} />);
    expect(host.textContent).toContain("14 von 106");
    expect(host.textContent).toContain("40 von 298");
    expect(host.textContent).toContain("7 von 118");
    expect(host.textContent).toContain("Verbrauchte Nüsse");
    expect(group(host, "Energieschnecken je Farbe")?.textContent).toContain(
      "Blaue Energieschnecken",
    );
    expect(group(host, "Erledigte Kreaturen")).toBeDefined();
  });
});

describe("SearchTable", () => {
  const rows = [
    { key: "a", label: "Fundament", value: 5 },
    { key: "b", label: "Band", value: 20 },
    { key: "c", label: "Wand", value: 10 },
  ];
  const names = (host: HTMLElement) =>
    [...host.querySelectorAll("tbody th")].map((el) => el.textContent);

  it("sortiert standardmäßig absteigend nach Anzahl und lässt sich umsortieren", () => {
    const host = render(<SearchTable title="Typen" rows={rows} />);
    expect(names(host)).toEqual(["Band", "Wand", "Fundament"]);
    const [nameSort] = host.querySelectorAll("thead button");
    act(() => (nameSort as HTMLElement).click());
    expect(names(host)).toEqual(["Band", "Fundament", "Wand"]);
    expect(host.querySelector("th[aria-sort=ascending]")).not.toBeNull();
    act(() => (nameSort as HTMLElement).click());
    expect(names(host)).toEqual(["Wand", "Fundament", "Band"]);
  });

  it("filtert per Suche und meldet leere Treffer", () => {
    const host = render(<SearchTable title="Typen" rows={rows} />);
    const input = host.querySelector("input") as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    const type = (value: string) =>
      act(() => {
        setValue?.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    type("an");
    expect(names(host)).toEqual(["Band", "Wand"]);
    expect(host.textContent).toContain("2 von 3 Einträgen");
    type("zzz");
    expect(host.textContent).toContain("Kein Eintrag passt zur Suche.");
  });
});
