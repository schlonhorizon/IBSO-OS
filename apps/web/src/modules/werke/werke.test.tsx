import type { Werk } from "@ibso/shared";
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

  it("zeigt die Detailseite mit Platzhalterbereichen", () => {
    const html = render("/werke/1", (client) =>
      client.setQueryData(werkeKeys.detail(1), base),
    );
    expect(html).toContain("Eisenwerk Nord");
    expect(html).toContain("Fertigt Eisenplatten.");
    expect(html).toContain("Rezept");
    expect(html).toContain("Lieferungen");
    expect(html).toContain("Archivieren");
    expect(html).toContain("Tom");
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
