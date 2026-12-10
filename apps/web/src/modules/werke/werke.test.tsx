import type { Werk, WerkRecipe } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { ToastProvider } from "../../ui";
import { werkeKeys } from "./api";
import { WerkDetailPage } from "./detail-page";
import { WerkeListPage } from "./list-page";

const base: Werk = {
  id: 1,
  name: "Eisenwerk Nord",
  description: "Fertigt Eisenplatten.\nZweite Zeile.",
  status: "im_bau",
  responsible: { id: 1, slug: "tom", name: "Tom" },
  imageUrl: "/api/werke/1/image?v=x",
  createdBy: { id: 1, name: "Tom" },
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-02T10:00:00.000Z",
  archivedAt: null,
};
const withoutImage: Werk = {
  ...base,
  id: 2,
  name: "Kupferhütte",
  status: "in_betrieb",
  imageUrl: null,
  responsible: null,
};

const ref = (
  id: number,
  name: string,
  status: Werk["status"] = "in_betrieb",
) => ({
  id,
  name,
  status,
  archived: false,
});

const recipe: WerkRecipe = {
  werkId: 1,
  mode: "simple",
  plan: null,
  power: { consumptionMw: 45, generationMw: 0 },
  inputs: [
    {
      id: 1,
      product: "Desc_OreIron_C",
      productName: "Eisenerz",
      unit: "items",
      rate: 120,
    },
  ],
  deliveries: [
    {
      id: 7,
      from: ref(5, "Wasserwerk", "stillgelegt"),
      product: "Desc_Water_C",
      productName: "Wasser",
      unit: "m3",
      rate: 30,
      gap: "stillgelegt",
    },
  ],
  outputs: [
    {
      id: 2,
      product: "Desc_IronIngot_C",
      productName: "Eisenbarren",
      unit: "items",
      rate: 480,
      byproduct: false,
      reserve: 100,
      planned: 160,
      free: 220,
      status: "ok",
      deliveries: [{ id: 3, to: ref(9, "Stahlwerk"), rate: 160 }],
    },
    {
      id: 4,
      product: "Desc_Water_C",
      productName: "Abwasser",
      unit: "m3",
      rate: 20,
      byproduct: true,
      reserve: 0,
      planned: 30,
      free: -10,
      status: "ueberbucht",
      deliveries: [{ id: 5, to: ref(9, "Stahlwerk"), rate: 30 }],
    },
  ],
  orphanDeliveries: [],
};

function render(entry: string, seed: (client: QueryClient) => void) {
  const client = new QueryClient();
  seed(client);
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Routes>
            <Route path="/werke" element={<WerkeListPage />} />
            <Route path="/werke/:id" element={<WerkDetailPage />} />
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const seedList = (client: QueryClient) =>
  client.setQueryData(werkeKeys.list({}), [base, withoutImage]);

describe("Werksregister", () => {
  it("zeigt Kacheln mit Titelbild, Platzhalter, Name und Status", () => {
    const html = render("/werke", seedList);
    expect(html).toContain("Eisenwerk Nord");
    expect(html).toContain("Kupferhütte");
    expect(html).toContain('src="/api/werke/1/image?v=x"');
    expect(html).toContain("Kein Titelbild");
    expect(html).toContain("Im Bau");
    expect(html).toContain("In Betrieb");
    expect(html).not.toContain("<table");
  });

  it("zeigt in der Tabelle dieselben Werke mit Verantwortlichem", () => {
    const html = render("/werke?ansicht=tabelle", seedList);
    expect(html).toContain("<table");
    expect(html).toContain("Zuletzt geändert");
    expect(html).toContain("Eisenwerk Nord");
    expect(html).toContain("Kupferhütte");
    expect(html).toContain("Tom");
  });

  it("nutzt Suche, Status und Archivfilter als Abfrage", () => {
    const html = render("/werke?q=eisen&status=im_bau&archiv=1", (client) =>
      client.setQueryData(
        werkeKeys.list({ q: "eisen", status: "im_bau", archived: "include" }),
        [{ ...base, archivedAt: "2026-12-03T10:00:00.000Z" }],
      ),
    );
    expect(html).toContain("Eisenwerk Nord");
    expect(html).toContain("archiviert");
    expect(html).not.toContain("Kupferhütte");
  });

  it("meldet leere Treffer und ein leeres Register getrennt", () => {
    const none = render("/werke?q=zzz", (client) =>
      client.setQueryData(werkeKeys.list({ q: "zzz" }), []),
    );
    expect(none).toContain("Keine Treffer");
    const empty = render("/werke", (client) =>
      client.setQueryData(werkeKeys.list({}), []),
    );
    expect(empty).toContain("Noch keine Werke eingetragen");
  });

  it("zeigt die Detailseite mit Rezept, Lieferungen und Verteilung", () => {
    const html = render("/werke/1", (client) => {
      client.setQueryData(werkeKeys.detail(1), base);
      client.setQueryData(werkeKeys.recipe(1), recipe);
    });
    expect(html).toContain("Eisenwerk Nord");
    expect(html).toContain("Fertigt Eisenplatten.");
    expect(html).toContain("Archivieren");
    expect(html).toContain("Tom");
    // Rezept: Eingänge, Ausgänge, Strom mit Einheiten.
    expect(html).toContain(">Rezept<");
    expect(html).toContain("Eisenerz");
    expect(html).toContain("120 Stück/min");
    expect(html).toContain("Nebenprodukt");
    expect(html).toContain("Reserve 100 Stück/min");
    expect(html).toContain("20 m³/min");
    expect(html).toContain("45 MW");
    // Lieferungen: Lieferant stillgelegt → unterversorgt.
    expect(html).toContain(">Lieferungen<");
    expect(html).toContain("Wasserwerk");
    expect(html).toContain("Unterversorgt: Lieferant stillgelegt");
    // Verteilung: Empfänger, Rest frei, Status.
    expect(html).toContain(">Verteilung<");
    expect(html).toContain("Stahlwerk");
    expect(html).toContain("Rest frei");
    expect(html).toContain("220 Stück/min");
    expect(html).toContain("In Ordnung");
    expect(html).toContain("Überbucht");
  });

  it("meldet ein leeres Rezept und lädt es sonst nach", () => {
    const empty = render("/werke/1", (client) => {
      client.setQueryData(werkeKeys.detail(1), base);
      client.setQueryData(werkeKeys.recipe(1), {
        ...recipe,
        inputs: [],
        deliveries: [],
        outputs: [],
      });
    });
    expect(empty).toContain("Keine Rohstoff-Eingänge eingetragen.");
    expect(empty).toContain("Keine Ausgänge eingetragen.");
    expect(empty).toContain("Ohne Ausgänge gibt es nichts zu verteilen.");
    const loading = render("/werke/1", (client) =>
      client.setQueryData(werkeKeys.detail(1), base),
    );
    expect(loading).toContain("Rezept wird geladen");
  });

  it("bietet bei archivierten Werken die Wiederherstellung an", () => {
    const html = render("/werke/2", (client) =>
      client.setQueryData(werkeKeys.detail(2), {
        ...withoutImage,
        archivedAt: "2026-12-03T10:00:00.000Z",
      }),
    );
    expect(html).toContain("Wiederherstellen");
    expect(html).toContain("ausgeblendet");
  });
});
