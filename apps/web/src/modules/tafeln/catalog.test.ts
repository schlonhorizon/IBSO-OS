import type { TafelDataSnapshot } from "@ibso/shared";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_TAFEL_DATA, fetchTafelData } from "./api";
import {
  ALL_TAFEL_IDS,
  buildLaufbandItems,
  buildTafelnByFormat,
  employeeOfMonth,
  emptyGroup,
  latestNorm,
  pickEinblendungEntry,
  selectTafelForSlot,
  seriesWithFreeNumbers,
} from "./catalog";

const SAMPLE_DATE = new Date("2026-12-07T12:00:00.000Z");

const SAMPLE_DATA: TafelDataSnapshot = {
  profiles: [
    {
      id: 1,
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      isFun: false,
    },
    {
      id: 2,
      slug: "grill",
      name: "Grill",
      photo: "/team/grill.jpg",
      isFun: false,
    },
  ],
  series: [
    { code: 1100, title: "Fundamente" },
    { code: 2200, title: "Förderbänder" },
  ],
  norms: [
    {
      id: 10,
      number: 1101,
      part: 0,
      ibsoId: "IBSO 1101",
      seriesCode: 1100,
      title: "Standardfundament",
      blueprintName: "IBSO 1101 - Standardfundament",
      createdById: 1,
      createdByName: "Tom",
      createdBy: {
        id: 1,
        slug: "tom",
        name: "Tom",
        photo: "/team/tom.jpg",
        isFun: false,
      },
      createdAt: "2026-12-01T10:00:00.000Z",
    },
    {
      id: 11,
      number: 1101,
      part: 1,
      ibsoId: "IBSO 1101-1",
      seriesCode: 1100,
      title: "Standardfundament Ecke",
      blueprintName: "IBSO 1101-1 - Standardfundament Ecke",
      createdById: 1,
      createdByName: "Tom",
      createdBy: {
        id: 1,
        slug: "tom",
        name: "Tom",
        photo: "/team/tom.jpg",
        isFun: false,
      },
      createdAt: "2026-12-03T10:00:00.000Z",
    },
    {
      id: 12,
      number: 2201,
      part: 0,
      ibsoId: "IBSO 2201",
      seriesCode: 2200,
      title: "Förderbandbrücke",
      blueprintName: "IBSO 2201 - Förderbandbrücke",
      createdById: 2,
      createdByName: "Grill",
      createdBy: {
        id: 2,
        slug: "grill",
        name: "Grill",
        photo: "/team/grill.jpg",
        isFun: false,
      },
      createdAt: "2026-11-28T10:00:00.000Z",
    },
  ],
};

describe("Tafeln-Katalog & Daten-Tafeln", () => {
  it("blendet alle 4 Daten-Tafeln aus, solange keine Daten vorliegen", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, { now: SAMPLE_DATE });
    const ids = [...catalog.s, ...catalog.m, ...catalog.l].map((t) => t.id);

    expect(ids).toHaveLength(12);
    expect(ids).not.toContain("fresh");
    expect(ids).not.toContain("emptygroup");
    expect(ids).not.toContain("mdm");
    expect(ids).not.toContain("frei");
  });

  it("liefert alle 16 Tafeln der alten Seite bei vollständigen Daten", () => {
    const catalog = buildTafelnByFormat(SAMPLE_DATA, {
      now: SAMPLE_DATE,
      pickSeriesIndex: () => 0,
    });
    const ids = [...catalog.s, ...catalog.m, ...catalog.l].map((t) => t.id);

    expect(catalog.s).toHaveLength(4);
    expect(catalog.m).toHaveLength(6);
    expect(catalog.l).toHaveLength(6);
    expect(new Set(ids)).toEqual(new Set(ALL_TAFEL_IDS));
  });

  it("ermittelt neueste Norm, Mitarbeiter des Monats, freie Nummern und leere Hauptgruppe", () => {
    expect(latestNorm(SAMPLE_DATA.norms)?.id).toBe(12);

    const mdm = employeeOfMonth(
      SAMPLE_DATA.norms,
      SAMPLE_DATA.profiles,
      SAMPLE_DATE,
    );
    expect(mdm).toEqual({
      name: "Tom",
      count: 2,
      slug: "tom",
      photo: "/team/tom.jpg",
      href: "/profil/tom",
    });

    // Teilnorm 1101-1 belegt dieselbe Grundnummer 1101 -> 98 frei in Reihe 1100.
    const free = seriesWithFreeNumbers(SAMPLE_DATA.series, SAMPLE_DATA.norms);
    expect(free).toEqual([
      { code: 1100, free: 98 },
      { code: 2200, free: 98 },
    ]);

    expect(emptyGroup(SAMPLE_DATA.series)).toBe(3000);
    expect(emptyGroup([])).toBeNull();
  });

  it("nutzt für Autoren ohne Profil einen Verzeichnis-Link ohne Foto", () => {
    const mdm = employeeOfMonth(
      [
        {
          id: 50,
          number: 1105,
          part: 0,
          ibsoId: "IBSO 1105",
          seriesCode: 1100,
          title: "Gastbauplan",
          blueprintName: "",
          createdById: null,
          createdByName: "Gast",
          createdBy: null,
          createdAt: "2026-12-05T08:00:00.000Z",
        },
      ],
      [],
      SAMPLE_DATE,
    );

    expect(mdm).toEqual({
      name: "Gast",
      count: 1,
      slug: null,
      photo: null,
      href: "/verzeichnis?autor=Gast",
    });
  });

  it("verhindert doppelte Tafeln auf gegenüberliegenden Plätzen", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    const chosen = selectTafelForSlot(catalog.s, 0, "lkw");
    expect(chosen?.id).toBe("drink");
  });

  it("priorisiert aktive Daten-Tafeln im Laufband und bei der Einblendung", () => {
    const catalog = buildTafelnByFormat(SAMPLE_DATA, {
      now: SAMPLE_DATE,
      pickSeriesIndex: () => 0,
    });
    const laufband = buildLaufbandItems(catalog);
    expect(laufband.slice(0, 4).map((item) => item.id)).toEqual([
      "fresh",
      "emptygroup",
      "mdm",
      "frei",
    ]);

    expect(pickEinblendungEntry(catalog)?.id).toBe("mdm");
  });

  it("lädt Daten fehlertolerant über /api/normen und /api/team", async () => {
    const okFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "/api/normen/norms") {
        return new Response(JSON.stringify(SAMPLE_DATA.norms), { status: 200 });
      }
      if (url === "/api/normen/series") {
        return new Response(JSON.stringify(SAMPLE_DATA.series), {
          status: 200,
        });
      }
      if (url === "/api/team/profiles") {
        return new Response(JSON.stringify(SAMPLE_DATA.profiles), {
          status: 200,
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const loaded = await fetchTafelData(okFetch);
    expect(loaded.norms).toHaveLength(3);
    expect(loaded.series).toHaveLength(2);
    expect(loaded.profiles).toHaveLength(2);

    const missingFetch = vi.fn(
      async () => new Response("Not Found", { status: 404 }),
    ) as unknown as typeof fetch;
    const empty = await fetchTafelData(missingFetch);
    expect(empty).toEqual(EMPTY_TAFEL_DATA);
  });
});
