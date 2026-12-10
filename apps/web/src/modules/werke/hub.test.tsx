// @vitest-environment jsdom
import type { CapacityResult } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ToastProvider } from "../../ui";
import { werkeKeys } from "./api";
import { summarizeCapacity, WerkeHubWidget, WerkeTileMetric } from "./hub";
import { manifest } from "./index";
import { WerkeListPage } from "./list-page";

const ref = (id: number, name: string) => ({
  id,
  name,
  status: "in_betrieb" as const,
  archived: false,
});

type Product = CapacityResult["products"][number];

const product = (
  key: string,
  name: string,
  numbers: Pick<
    Product,
    "produced" | "planned" | "reserve" | "free" | "status"
  >,
): Product => ({
  product: key,
  productName: name,
  unit: "items",
  producers: [
    { werk: ref(1, "Betonwerk"), rate: numbers.produced, reserve: 0 },
  ],
  deliveries: [],
  ...numbers,
});

// Fixture, absichtlich unsortiert; dieselbe Form liefert GET /api/werke/kapazitaet.
const FIXTURE: CapacityResult = {
  includePlanned: false,
  products: [
    product("beton", "Beton", {
      produced: 480,
      planned: 160,
      reserve: 0,
      free: 320,
      status: "ok",
    }),
    product("eisen", "Eisenplatte", {
      produced: 100,
      planned: 130,
      reserve: 0,
      free: -30,
      status: "ueberbucht",
    }),
    product("kupfer", "Kupferdraht", {
      produced: 100,
      planned: 80,
      reserve: 40,
      free: -20,
      status: "reserve",
    }),
    product("glas", "Glas", {
      produced: 90,
      planned: 10,
      reserve: 0,
      free: 80,
      status: "ok",
    }),
    product("holz", "Holzbrett", {
      produced: 60,
      planned: 10,
      reserve: 0,
      free: 50,
      status: "ok",
    }),
    product("sand", "Sand", {
      produced: 30,
      planned: 10,
      reserve: 0,
      free: 20,
      status: "ok",
    }),
  ],
  power: { generatedMw: 300, consumedMw: 250, freeMw: 50 },
  undersupplied: [],
};

const CALM: CapacityResult = {
  ...FIXTURE,
  products: FIXTURE.products.filter((entry) => entry.status === "ok"),
};

function render(
  node: React.ReactNode,
  capacity: CapacityResult = FIXTURE,
  entry = "/",
) {
  const client = new QueryClient();
  client.setQueryData(werkeKeys.capacity(false), capacity);
  client.setQueryData(
    werkeKeys.list({ status: "in_betrieb" }),
    capacity.products.map((entry) => entry.producers[0]?.werk),
  );
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

function doc(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}

const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, " ").trim() ?? "";

describe("Hub-Widget Werke", () => {
  it("meldet Widget und Kachel-Kennzahl im Manifest an", () => {
    expect(manifest.hub?.widget).toBe(WerkeHubWidget);
    expect(manifest.hub?.tileMetric).toBe(WerkeTileMetric);
  });

  it("leitet Probleme, größte freie Kapazitäten und Strom ab", () => {
    const summary = summarizeCapacity(FIXTURE);
    expect(summary.problems.map((entry) => entry.productName)).toEqual([
      "Eisenplatte",
      "Kupferdraht",
    ]);
    expect(summary.largestFree.map((entry) => entry.productName)).toEqual([
      "Beton",
      "Glas",
      "Holzbrett",
    ]);
    expect(summary.power).toEqual(FIXTURE.power);
  });

  it("zeigt dieselben Werte wie die Kapazitätsansicht", () => {
    const widget = doc(render(<WerkeHubWidget />));
    const view = doc(
      render(
        <ToastProvider>
          <WerkeListPage />
        </ToastProvider>,
        FIXTURE,
        "/werke?ansicht=kapazitaet",
      ),
    );
    const rows = new Map(
      [...view.querySelectorAll("tbody tr[data-status]")].map((row) => [
        row.querySelector("th")?.textContent ?? "",
        [...row.querySelectorAll("td")].map(text),
      ]),
    );
    const cell = (name: string) =>
      [...rows.entries()].find(([key]) => key.includes(name))?.[1] ?? [];
    // Spalten: Produziert, Verplant, Reserve, Frei, Anteil, Status.
    const free = (name: string) => cell(name)[3];
    const status = (name: string) => cell(name)[5];

    const problems = [
      ...widget.querySelectorAll("[data-werke-hub-problems] li"),
    ];
    expect(problems).toHaveLength(2);
    for (const item of problems) {
      const name = text(item.querySelector("span"));
      expect(text(item)).toContain(`${free(name)} frei`);
      expect(text(item)).toContain(status(name));
    }
    expect(problems[0]?.getAttribute("data-status")).toBe("ueberbucht");
    expect(problems[1]?.getAttribute("data-status")).toBe("reserve");

    const largest = [...widget.querySelectorAll("[data-werke-hub-free] li")];
    expect(largest).toHaveLength(3);
    for (const item of largest) {
      const name = text(item.querySelector("span"));
      expect(text(item)).toContain(free(name));
    }

    for (const [key, label] of [
      ["generated", "Erzeugt"],
      ["consumed", "Verbraucht"],
      ["free", "Frei"],
    ] as const) {
      const widgetValue = text(
        widget.querySelector(`[data-werke-hub-power="${key}"]`),
      );
      const group = view.querySelector('[aria-label="Strombilanz"]');
      const viewItem = [...(group?.children ?? [])].find((child) =>
        text(child).includes(label),
      );
      expect(text(viewItem)).toContain(widgetValue.split(" MW")[0]);
      expect(widgetValue).toMatch(/MW/);
    }
  });

  it("warnt über Tokens und verlinkt die Kapazitätsansicht", () => {
    const html = render(<WerkeHubWidget />);
    expect(html).toContain("border-l-danger");
    expect(html).toContain("border-l-warning");
    expect(html).not.toContain("Keine Engpässe gemeldet.");
    expect(html).not.toContain("style=");
    const link = doc(html).querySelector('a[href="/werke?ansicht=kapazitaet"]');
    expect(text(link)).toBe("Zur Kapazitätsansicht");
  });

  it("meldet ohne Probleme: Keine Engpässe gemeldet.", () => {
    const html = render(<WerkeHubWidget />, CALM);
    expect(html).toContain("Keine Engpässe gemeldet.");
    expect(html).not.toContain("data-werke-hub-problems");
  });

  it("zeigt die Anzahl der Werke in Betrieb als Kennzahl", () => {
    expect(text(doc(render(<WerkeTileMetric />)).body)).toBe("6 in Betrieb");
  });
});
