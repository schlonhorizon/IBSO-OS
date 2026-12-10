import type { CapacityResult } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ToastProvider } from "../../ui";
import { werkeKeys } from "./api";
import { arrangeProducts, CapacityBar, CapacityDetail } from "./capacity-view";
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
  deliveries: [
    { from: ref(1, "Betonwerk"), to: ref(2, "Stahlwerk"), rate: 50 },
  ],
  ...numbers,
});

const beton = product("beton", "Beton", {
  produced: 480,
  planned: 160,
  reserve: 0,
  free: 320,
  status: "ok",
});
const eisen = product("eisen", "Eisenplatte", {
  produced: 100,
  planned: 130,
  reserve: 0,
  free: -30,
  status: "ueberbucht",
});
const kupfer = product("kupfer", "Kupferdraht", {
  produced: 100,
  planned: 80,
  reserve: 40,
  free: -20,
  status: "reserve",
});
const result: CapacityResult = {
  includePlanned: false,
  products: [beton, eisen, kupfer],
  power: { generatedMw: 300, consumedMw: 250, freeMw: 50 },
  undersupplied: [],
};

function render(entry: string, plan = false) {
  const client = new QueryClient();
  client.setQueryData(werkeKeys.capacity(plan), result);
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <WerkeListPage />
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const names = (items: readonly Product[]) =>
  items.map((entry) => entry.productName);

describe("Kapazitätsansicht: Aufbereitung", () => {
  const base = { q: "", sort: "frei_ab", filter: "alle" } as const;

  it("sortiert standardmäßig nach frei absteigend", () => {
    expect(names(arrangeProducts(result.products, base))).toEqual([
      "Beton",
      "Kupferdraht",
      "Eisenplatte",
    ]);
    expect(
      names(arrangeProducts(result.products, { ...base, sort: "frei_auf" })),
    ).toEqual(["Eisenplatte", "Kupferdraht", "Beton"]);
    expect(
      names(arrangeProducts(result.products, { ...base, sort: "produkt" })),
    ).toEqual(["Beton", "Eisenplatte", "Kupferdraht"]);
  });

  it("filtert nach freien Produkten, Problemen und Suchbegriff", () => {
    expect(
      names(arrangeProducts(result.products, { ...base, filter: "frei" })),
    ).toEqual(["Beton"]);
    expect(
      names(arrangeProducts(result.products, { ...base, filter: "probleme" })),
    ).toEqual(["Kupferdraht", "Eisenplatte"]);
    expect(
      names(arrangeProducts(result.products, { ...base, q: " EISEN " })),
    ).toEqual(["Eisenplatte"]);
  });
});

describe("Kapazitätsansicht: Darstellung", () => {
  it("zeigt Strombilanz, Zeilen mit Status und den Schalter", () => {
    const html = render("/werke?ansicht=kapazitaet");
    expect(html).toContain("Strombilanz");
    expect(html).toContain("300 MW");
    expect(html).toContain("250 MW");
    expect(html).toContain("50 MW");
    expect(html).toContain("Produziert");
    expect(html).toContain("Verplant");
    expect(html).toContain("Reserve");
    expect(html).toContain("Beton");
    expect(html).toContain("Überbucht");
    expect(html).toContain("Reserve angegriffen");
    expect(html).toContain('data-status="ueberbucht"');
    expect(html).toContain("Geplante Werke einrechnen");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("Kapazität");
  });

  it("wendet Filter und Suche aus der Adresse an", () => {
    const html = render("/werke?ansicht=kapazitaet&filter=probleme");
    expect(html).toContain("Eisenplatte");
    expect(html).not.toContain(">Beton<");
    const none = render("/werke?ansicht=kapazitaet&produkt=zzz");
    expect(none).toContain("Keine Treffer");
  });

  it("liest den Schalter für geplante Werke aus der Adresse", () => {
    const html = render("/werke?ansicht=kapazitaet&geplant=1", true);
    expect(html).toContain('aria-pressed="true"');
  });

  it("färbt Balken über Tokens: rot überbucht, gelb Reserve, grün frei", () => {
    const over = renderToStaticMarkup(<CapacityBar product={eisen} />);
    expect(over).toContain("fill-danger");
    const reserve = renderToStaticMarkup(<CapacityBar product={kupfer} />);
    expect(reserve).toContain("fill-warning");
    const free = renderToStaticMarkup(<CapacityBar product={beton} />);
    expect(free).toContain("fill-success");
    expect(free).not.toContain("fill-danger");
  });

  it("listet im Detail Erzeuger und Bezieher mit Mengen", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <CapacityDetail product={beton} />
      </MemoryRouter>,
    );
    expect(html).toContain("Erzeugt von");
    expect(html).toContain("Betonwerk");
    expect(html).toContain("480 Stück/min");
    expect(html).toContain("Stahlwerk");
    expect(html).toContain("aus Betonwerk");
    expect(html).toContain("50 Stück/min");
  });

  it("stellt den Archiv-Schalter ohne überlaufende Texte dar", () => {
    const client = new QueryClient();
    client.setQueryData(werkeKeys.list({}), []);
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/werke"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <WerkeListPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(html).toContain("Archivierte Werke anzeigen");
    expect(html).not.toContain("Ausgeblendet");
    expect(html).not.toContain("Sichtbar");
  });
});
