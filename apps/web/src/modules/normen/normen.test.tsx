import type { AuthorsResponse, Group, Norm, Series } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { ToastProvider } from "../../ui";
import { normenKeys } from "./api";
import { NormenHero } from "./components/hero";
import { NormenHubWidget, NormenTileMetric } from "./hub";
import { BoardPage } from "./routes/board-page";
import { DetailPage } from "./routes/detail-page";
import { GeneratorPage } from "./routes/generator-page";
import { ListPage } from "./routes/list-page";
import {
  readCollapsedGroups,
  readCollapsedSeries,
  readRememberedAuthorId,
  writeCollapsedGroups,
  writeCollapsedSeries,
  writeRememberedAuthorId,
} from "./storage";
import {
  latestNorms,
  normOfTheDay,
  resolveDefaultAuthorId,
  suggestSeriesCode,
} from "./utils";

const SAMPLE_AUTHORS: AuthorsResponse = {
  currentProfileId: 2,
  authors: [
    { id: 1, slug: "tom", name: "Tom", photo: "/team/tom.jpg", isFun: false },
    {
      id: 2,
      slug: "grill",
      name: "Grill",
      photo: "/team/grill.jpg",
      isFun: false,
    },
    {
      id: 5,
      slug: "rudolf",
      name: "Rudolf der Schneemann",
      photo: "/team/rudolf.jpg",
      isFun: true,
    },
  ],
};

const SAMPLE_GROUPS: Group[] = [{ code: 1000, title: "Grundlagen" }];

const SAMPLE_SERIES: Series[] = [
  {
    code: 1000,
    title: "Bauplangrundlagen",
    description: "Raster und Ausrichtung",
    createdById: 1,
    createdByName: "",
    createdBy: SAMPLE_AUTHORS.authors[0] ?? null,
    createdAt: "2026-12-01T10:00:00.000Z",
    normCount: 1,
    nextNumber: 1002,
  },
  {
    code: 1100,
    title: "Grdl. Resourcen Norminisierung",
    description: "",
    createdById: null,
    createdByName: "IBSO",
    createdBy: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    normCount: 1,
    nextNumber: 1102,
  },
];

const SAMPLE_NORMS: Norm[] = [
  {
    id: 1,
    number: 1001,
    part: 0,
    ibsoId: "IBSO 1001",
    seriesCode: 1000,
    title: "Standard-Fundamentraster 8×8 m",
    blueprintName: "IBSO 1001 - Standard-Fundamentraster 8×8 m",
    description: "Ausrichtung am Weltgitter.",
    tags: "Fundament, Raster",
    createdById: 1,
    createdByName: "",
    createdBy: SAMPLE_AUTHORS.authors[0] ?? null,
    createdAt: "2026-12-02T10:00:00.000Z",
    updatedById: 2,
    updatedByName: "",
    updatedBy: SAMPLE_AUTHORS.authors[1] ?? null,
    updatedAt: "2026-12-03T10:00:00.000Z",
  },
  {
    id: 2,
    number: 1101,
    part: 0,
    ibsoId: "IBSO 1101",
    seriesCode: 1100,
    title: "Schmelzofen-Reihe",
    blueprintName: "IBSO 1101 - Schmelzofen-Reihe",
    description: "8 Schmelzöfen kompakt.",
    tags: "Erz, Schmelze",
    createdById: 2,
    createdByName: "",
    createdBy: SAMPLE_AUTHORS.authors[1] ?? null,
    createdAt: "2026-12-02T11:00:00.000Z",
    updatedById: 2,
    updatedByName: "",
    updatedBy: SAMPLE_AUTHORS.authors[1] ?? null,
    updatedAt: "2026-12-02T11:00:00.000Z",
  },
];

function createSeededClient() {
  const client = new QueryClient();
  client.setQueryData(normenKeys.authors, SAMPLE_AUTHORS);
  client.setQueryData(normenKeys.groups, SAMPLE_GROUPS);
  client.setQueryData(normenKeys.series, SAMPLE_SERIES);
  client.setQueryData(normenKeys.norms, SAMPLE_NORMS);
  client.setQueryData(normenKeys.norm(1), SAMPLE_NORMS[0]);
  client.setQueryData(normenKeys.next({ series: 1000 }), {
    number: 1002,
    part: 0,
    ibsoId: "IBSO 1002",
  });
  return client;
}

function renderRoute(initialEntry: string) {
  const client = createSeededClient();
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Routes>
            <Route path="/normen" element={<BoardPage />} />
            <Route path="/verzeichnis" element={<ListPage />} />
            <Route path="/neu" element={<GeneratorPage />} />
            <Route path="/norm/:id" element={<DetailPage />} />
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Modul Normen – Ansichten", () => {
  it("rendert den Hub-Kopf mit Video, Poster, Rückfall-HQ-Foto, neuen Texten und beiden Knöpfen", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <NormenHero />
      </MemoryRouter>,
    );

    expect(html).toContain("/hero.mp4");
    expect(html).toContain('poster="/hero-poster.jpg"');
    expect(html).toContain('src="/hq.jpg"');
    expect(html).toContain("motion-reduce:hidden");
    expect(html).toContain("fx-hero-shade");
    expect(html).toContain("IBSO-Hauptquartier");
    expect(html).toContain("Das Normsystem für echte Macher!");
    expect(html).toContain(
      "Jetzt neu: IBSO-OS! Alle Normen plus Fabrikplaner, Werksregister, Social Media, Shop, Statistiken und mehr in einem System!",
    );
    expect(html).toContain('href="/neu"');
    expect(html).toContain("+ Neue Norm");
    expect(html).toContain('href="/normen?hauptgruppe=neu"');
    expect(html).toContain("+ Neue Hauptgruppe");
  });

  it("rendert die Normtafel clean: Kopfzeile mit beiden Knöpfen, kein Video, Kennzahlen und einklappbare Hauptgruppen ohne Status", () => {
    const html = renderRoute("/normen");

    expect(html).toContain("Normtafel");
    expect(html).toContain("+ Neue Norm");
    expect(html).toContain("+ Neue Hauptgruppe");
    expect(html).not.toContain("/hero.mp4");
    expect(html).not.toContain("/hq.jpg");
    expect(html).not.toContain("<video");
    expect(html).not.toContain("Ein Standard für alles");
    expect(html).toContain("Hauptgruppen");
    expect(html).toContain("Normreihen");
    expect(html).toContain("Normen gesamt");
    expect(html).toContain("IBSO 1XXX");
    expect(html).toContain("Grundlagen");
    expect(html).toContain("Bauplangrundlagen");
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toContain("Entwurf");
    expect(html).not.toContain("Zurückgezogen");
  });

  it("bricht überlange Gruppennamen und Reihentitel ohne Leerzeichen mit wrap-anywhere um", () => {
    const longName = "X".repeat(200);
    const client = createSeededClient();
    client.setQueryData(normenKeys.groups, [{ code: 1000, title: longName }]);
    client.setQueryData(normenKeys.series, [
      { ...SAMPLE_SERIES[0], title: longName },
      SAMPLE_SERIES[1],
    ]);

    const boardHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/normen"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <BoardPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(boardHtml).toContain(longName);
    expect(boardHtml).toContain("wrap-anywhere");

    const listHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/verzeichnis"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <ListPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(listHtml).toContain(longName);
    expect(listHtml).toContain("wrap-anywhere");

    const generatorHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/neu?reihe=1000"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <GeneratorPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(generatorHtml).toContain(`Reihe IBSO 1000 · ${longName}`);
    expect(generatorHtml).toContain(
      "mt-3 min-h-6 wrap-anywhere border-t-[length:var(--border-mid)]",
    );
  });

  it("filtert das Verzeichnis über URL-Parameter und zeigt einklappbare Reihen ohne Status-Filter oder Status-Badges", () => {
    const allHtml = renderRoute("/verzeichnis");
    expect(allHtml).toContain("IBSO 1001");
    expect(allHtml).toContain("IBSO 1101");
    expect(allHtml).toContain("Alle Reihen einklappen");
    expect(allHtml).not.toContain("Alle Status");
    expect(allHtml).not.toContain("Entwurf");
    expect(allHtml).not.toContain("Zurückgezogen");

    const bySeriesHtml = renderRoute("/verzeichnis?reihe=1000");
    expect(bySeriesHtml).toContain("IBSO 1001");
    expect(bySeriesHtml).not.toContain("IBSO 1101");
    expect(bySeriesHtml).toContain("Reihe bearbeiten");

    const byAuthorHtml = renderRoute("/verzeichnis?autor=grill");
    expect(byAuthorHtml).toContain("IBSO 1101");
    expect(byAuthorHtml).not.toContain("IBSO 1001");

    const byQueryHtml = renderRoute("/verzeichnis?q=Schmelzofen");
    expect(byQueryHtml).toContain("IBSO 1101");
    expect(byQueryHtml).not.toContain("IBSO 1001");
  });

  it("rendert den Generator mit allen drei Modi, vorausgewähltem Sitzungsprofil und Vorschau-Plakette ohne Status-Feld", () => {
    const html = renderRoute("/neu");

    expect(html).toContain("Nächste freie Nummer");
    expect(html).toContain("Neuer Teil (-1, -2 …)");
    expect(html).toContain("Wunschnummer");
    expect(html).toContain("IBSO · Vorschau");
    expect(html).toContain("IBSO 1002");
    expect(html).toContain("Grill");
    expect(html).toContain("Gültig");
    expect(html).not.toContain("Entwurf");
    expect(html).not.toContain("Zurückgezogen");
  });

  it("rendert die Detailseite mit fester Gültig-Anzeige, Kopier-Buttons und Aktionen", () => {
    const html = renderRoute("/norm/1");

    expect(html).toContain("IBSO 1001");
    expect(html).toContain("Standard-Fundamentraster 8×8 m");
    expect(html).toContain("Gültig");
    expect(html).toContain("IBSO 1001 - Standard-Fundamentraster 8×8 m");
    expect(html).toContain("Fundament");
    expect(html).toContain("Tom");
    expect(html).toContain("Grill");
    expect(html).toContain("Bearbeiten");
    expect(html).toContain("Teil anlegen");
    expect(html).toContain("Löschen");
    expect(html).toContain("Kopieren");
  });
});

describe("Modul Normen – Hilfsfunktionen & Zustandsspeicherung", () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it("merkt sich eingeklappte Hauptgruppen, Reihen und gewählten Autor im localStorage", () => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value);
          },
          removeItem: (key: string) => {
            store.delete(key);
          },
        },
      },
      configurable: true,
      writable: true,
    });

    writeCollapsedGroups(new Set([2000, 1000]));
    expect(Array.from(readCollapsedGroups())).toEqual([1000, 2000]);

    writeCollapsedSeries(new Set([1100, 2100]));
    expect(Array.from(readCollapsedSeries())).toEqual([1100, 2100]);

    writeRememberedAuthorId(2);
    expect(readRememberedAuthorId()).toBe(2);
    writeRememberedAuthorId(null);
    expect(readRememberedAuthorId()).toBeNull();
  });

  it("schlägt die nächste freie Reihennummer vor und priorisiert das Sitzungsprofil als Autor", () => {
    expect(suggestSeriesCode(SAMPLE_SERIES, 1000)).toBe("1200");
    expect(suggestSeriesCode(SAMPLE_SERIES, 2000)).toBe("2000");
    expect(suggestSeriesCode(SAMPLE_SERIES, null)).toBe("2000");

    expect(resolveDefaultAuthorId(2, 1, SAMPLE_AUTHORS.authors)).toBe(2);
    expect(resolveDefaultAuthorId(null, 1, SAMPLE_AUTHORS.authors)).toBe(1);
    expect(
      resolveDefaultAuthorId(null, 999, SAMPLE_AUTHORS.authors),
    ).toBeNull();
  });
});

describe("Normen – Hub-Widget", () => {
  it("zeigt Norm des Tages, neueste Normen mit Kennung, Titel, Datum und Links sowie die Kennzahl", () => {
    const client = createSeededClient();
    const render = (node: React.ReactNode) =>
      renderToStaticMarkup(
        <MemoryRouter>
          <QueryClientProvider client={client}>{node}</QueryClientProvider>
        </MemoryRouter>,
      );
    const html = render(<NormenHubWidget />);
    expect(html).toContain("Norm des Tages");
    expect(html).toContain("Neueste Normen");
    expect(html).toContain("IBSO 1001");
    expect(html).toContain('href="/norm/1"');
    expect(html).toContain('href="/normen"');
    expect(render(<NormenTileMetric />)).toContain(
      `${SAMPLE_NORMS.length} Normen`,
    );
  });
});

describe("Normen – Hub-Auswahl", () => {
  function norm(id: number, createdAt: string): Norm {
    return { ...(SAMPLE_NORMS[0] as Norm), id, createdAt };
  }

  it("liefert die fünf zuletzt angelegten Normen, neueste zuerst", () => {
    const norms = [
      norm(1, "2026-12-01T10:00:00.000Z"),
      norm(2, "2026-12-05T10:00:00.000Z"),
      norm(3, "2026-12-03T10:00:00.000Z"),
      norm(4, "2026-12-07T10:00:00.000Z"),
      norm(5, "2026-12-02T10:00:00.000Z"),
      norm(6, "2026-12-06T10:00:00.000Z"),
      norm(7, "2026-12-06T10:00:00.000Z"),
    ];
    expect(latestNorms(norms).map((item) => item.id)).toEqual([4, 7, 6, 2, 3]);
    expect(norms.map((item) => item.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("wählt die Norm des Tages pro Kalendertag fest und wechselt am nächsten Tag", () => {
    const norms = [3, 1, 2, 5, 4].map((id) =>
      norm(id, "2026-12-01T10:00:00.000Z"),
    );
    const morning = new Date(2026, 11, 10, 0, 5);
    const evening = new Date(2026, 11, 10, 23, 55);
    const next = new Date(2026, 11, 11, 0, 5);

    const first = normOfTheDay(norms, morning);
    expect(first).toBeDefined();
    expect(normOfTheDay(norms, evening)?.id).toBe(first?.id);
    expect(normOfTheDay([...norms].reverse(), evening)?.id).toBe(first?.id);
    expect(normOfTheDay(norms, next)?.id).not.toBe(first?.id);
    // Feste Auswahl für den Stichtag: Tageszahl 20797 mod 5 = Index 2 der nach ID sortierten Liste.
    expect(first?.id).toBe(3);
    expect(normOfTheDay([], morning)).toBeUndefined();
  });
});
