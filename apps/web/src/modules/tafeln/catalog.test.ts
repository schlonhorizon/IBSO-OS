import type { ContributedTafel, TafelDataSnapshot } from "@ibso/shared";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_TAFEL_DATA, fetchTafelData } from "./api";
import {
  ALL_TAFEL_IDS,
  buildLaufbandItems,
  buildTafelnByFormat,
  employeeOfMonth,
  emptyGroup,
  gagTafelText,
  hasTafelEntryData,
  latestNorm,
  pickEinblendungEntry,
  resolveTafelEntryOrFallback,
  selectTafelForSlot,
  seriesWithFreeNumbers,
  type TafelEntryId,
} from "./catalog";

const SAMPLE_DATE = new Date("2026-12-07T12:00:00.000Z");

const FULL_ROUTES = new Set([
  "/",
  "/ui",
  "/verzeichnis",
  "/neu",
  "/profil/:slug",
]);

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

    expect(ids).toHaveLength(25);
    expect(ids).not.toContain("fresh");
    expect(ids).not.toContain("emptygroup");
    expect(ids).not.toContain("mdm");
    expect(ids).not.toContain("frei");
  });

  it("liefert alle 29 Tafeln bei vollständigen Daten", () => {
    const catalog = buildTafelnByFormat(SAMPLE_DATA, {
      now: SAMPLE_DATE,
      pickSeriesIndex: () => 0,
      availableRoutes: FULL_ROUTES,
    });
    const ids = [...catalog.s, ...catalog.m, ...catalog.l].map((t) => t.id);

    expect(catalog.s).toHaveLength(5);
    expect(catalog.m).toHaveLength(13);
    expect(catalog.l).toHaveLength(11);
    expect(new Set(ids)).toEqual(new Set(ALL_TAFEL_IDS));
  });

  it("führt die sieben Gag-Tafeln mit festem Format, Wortlaut und ohne Daten", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, { now: SAMPLE_DATE });
    const expected = [
      [
        "wochenende",
        "m",
        "Förderbänder kennen kein Wochenende. Warum verlangst du dann eins?",
      ],
      ["flxwdns", "s", "Heißt es jetzt FlxwDNS oder DNSFlxw? Niemand weiß!"],
      ["strom99", "m", "Kein Strom? Die Ursache ist zu 99 % FlxwDNS."],
      ["hohoho", "l", "Ho, Ho, Ho"],
      ["fuerdich", "m", "IBSO ist für dich da! Nur solange du arbeitest."],
      [
        "supervisor",
        "l",
        "Probleme? Wie machen wa's? Bei Fragen an den Supervisor wenden.",
      ],
      [
        "aufzug",
        "l",
        "Der Spaceelevator darf nicht zu Vergnügungszwecken verwendet werden.",
      ],
    ] as const;
    const items = buildLaufbandItems(catalog);

    for (const [id, format, text] of expected) {
      expect(ALL_TAFEL_IDS).toContain(id);
      const entry = catalog[format].find((e) => e.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.format).toBe(format);
      expect(entry?.isData).toBe(false);
      expect(items.find((item) => item.id === id)?.text).toBe(text);
    }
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
    expect(emptyGroup(null)).toBeNull();
  });

  it("blendet „Mitarbeiter des Monats“ aus, wenn Profil oder echtes Foto fehlt (keine erfundenen Fotopfade)", () => {
    const guestNorm = {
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
    };

    // Autor ohne Profil darf nicht gewinnen.
    expect(employeeOfMonth([guestNorm], [], SAMPLE_DATE)).toBeNull();

    // Profil ohne echtes Foto darf keinen Pfad /team/<slug>.jpg erfinden.
    const noPhotoNorm = {
      ...guestNorm,
      id: 51,
      createdById: 9,
      createdByName: "OhneFoto",
      createdBy: {
        id: 9,
        slug: "ohne-foto",
        name: "OhneFoto",
        photo: "",
        isFun: false,
      },
    };
    expect(
      employeeOfMonth(
        [noPhotoNorm],
        [
          {
            id: 9,
            slug: "ohne-foto",
            name: "OhneFoto",
            photo: "   ",
            isFun: false,
          },
        ],
        SAMPLE_DATE,
      ),
    ).toBeNull();

    // Wenn ein anderer Autor Profil + Foto hat, gewinnt nur dieser.
    const winner = employeeOfMonth(
      [guestNorm, { ...guestNorm, id: 52 }, ...(SAMPLE_DATA.norms ?? [])],
      SAMPLE_DATA.profiles,
      SAMPLE_DATE,
    );
    expect(winner?.slug).toBe("tom");
    expect(winner?.photo).toBe("/team/tom.jpg");
  });

  it("blendet „Freie Nummern“ bei Teilausfall von /norms oder /series aus", async () => {
    // /series antwortet, /norms schlägt fehl -> norms ist null, nicht [].
    const partialFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : String(input);
      if (url.endsWith("/api/normen/series")) {
        return new Response(JSON.stringify(SAMPLE_DATA.series), {
          status: 200,
        });
      }
      if (url.endsWith("/api/normen/norms")) {
        return new Response("Internal Server Error", { status: 500 });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const partial = await fetchTafelData(partialFetch);
    expect(partial.series).toHaveLength(2);
    expect(partial.norms).toBeNull();
    expect(seriesWithFreeNumbers(partial.series, partial.norms)).toEqual([]);

    const catalog = buildTafelnByFormat(partial, { now: SAMPLE_DATE });
    expect(catalog.m.map((entry) => entry.id)).not.toContain("frei");

    // Ungültiges JSON bei /norms führt ebenfalls zu null und blendet „Freie Nummern“ aus.
    const invalidJsonFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : String(input);
      if (url.endsWith("/api/normen/series")) {
        return new Response(JSON.stringify(SAMPLE_DATA.series), {
          status: 200,
        });
      }
      if (url.endsWith("/api/normen/norms")) {
        return new Response(JSON.stringify({ invalid: true }), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    }) as unknown as typeof fetch;

    const invalid = await fetchTafelData(invalidJsonFetch);
    expect(invalid.norms).toBeNull();
    expect(seriesWithFreeNumbers(invalid.series, invalid.norms)).toEqual([]);

    // Wenn beide Endpunkte gültig antworten (auch leere Normliste []), gilt das Ergebnis.
    expect(seriesWithFreeNumbers(SAMPLE_DATA.series, [])).toEqual([
      { code: 1100, free: 99 },
      { code: 2200, free: 99 },
    ]);
  });

  it("verhindert doppelte Tafeln bei Startplatzierung und wechselt trotzdem bei genau 2 S-Tafeln", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    expect(catalog.s.map((t) => t.id)).toEqual(["lkw", "drink", "flxwdns"]);

    // Die Zwei-Tafeln-Rotation bleibt ein Sonderfall: eine Liste mit genau 2 Einträgen.
    const pair = catalog.s.slice(0, 2);

    // Erstplatzierung ohne aktuelle Tafel vermeidet den Partner.
    const chosen = selectTafelForSlot(pair, 0, "lkw");
    expect(chosen?.id).toBe("drink");

    // Rotation mit genau 2 S-Tafeln: Partnerprüfung darf den Wechsel nicht einfrieren.
    let leftId = selectTafelForSlot(pair, 0, null)?.id ?? null;
    let rightId = selectTafelForSlot(pair, 1, leftId)?.id ?? null;
    expect([leftId, rightId]).toEqual(["lkw", "drink"]);

    let leftStep = 0;
    let rightStep = 1;
    for (let round = 0; round < 3; round++) {
      leftStep += 1;
      const nextLeft = selectTafelForSlot(pair, leftStep, rightId, leftId);
      expect(nextLeft?.id).not.toBe(leftId);
      leftId = nextLeft?.id ?? null;

      rightStep += 1;
      const nextRight = selectTafelForSlot(pair, rightStep, leftId, rightId);
      expect(nextRight?.id).not.toBe(rightId);
      rightId = nextRight?.id ?? null;

      // Nach beiden versetzten Wechseln zeigen die Seiten wieder unterschiedliche Tafeln.
      expect(leftId).not.toBe(rightId);
    }
  });

  it("hält „Förderband-Spaghetti“ und „Heute schon genormt?“ ohne 404-Links vor #5 sichtbar", () => {
    const withoutNormen = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
      availableRoutes: new Set(["/", "/ui"]),
    });
    const spaghettiNoRoute = withoutNormen.l.find(
      (entry) => entry.id === "spaghetti",
    );
    const stempelNoRoute = withoutNormen.l.find(
      (entry) => entry.id === "stempel",
    );
    expect(spaghettiNoRoute).toBeDefined();
    expect(stempelNoRoute).toBeDefined();
    expect(
      spaghettiNoRoute?.id === "spaghetti" ? spaghettiNoRoute.href : "bad",
    ).toBeUndefined();
    expect(
      stempelNoRoute?.id === "stempel" ? stempelNoRoute.href : "bad",
    ).toBeUndefined();

    const laufbandNoRoute = buildLaufbandItems(withoutNormen);
    expect(
      laufbandNoRoute.find((item) => item.id === "spaghetti")?.href,
    ).toBeUndefined();
    expect(
      laufbandNoRoute.find((item) => item.id === "stempel")?.href,
    ).toBeUndefined();

    // Sobald /verzeichnis und /neu registriert sind, werden die Links aktiv.
    const withNormen = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
      availableRoutes: FULL_ROUTES,
    });
    const spaghettiWithRoute = withNormen.l.find(
      (entry) => entry.id === "spaghetti",
    );
    const stempelWithRoute = withNormen.l.find(
      (entry) => entry.id === "stempel",
    );
    expect(
      spaghettiWithRoute?.id === "spaghetti" ? spaghettiWithRoute.href : null,
    ).toBe("/verzeichnis");
    expect(
      stempelWithRoute?.id === "stempel" ? stempelWithRoute.href : null,
    ).toBe("/neu");
  });

  it("priorisiert aktive Daten-Tafeln im Laufband und bei der Einblendung", () => {
    const catalog = buildTafelnByFormat(SAMPLE_DATA, {
      now: SAMPLE_DATE,
      pickSeriesIndex: () => 0,
      availableRoutes: FULL_ROUTES,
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
      const url = typeof input === "string" ? input : String(input);
      if (url.endsWith("/api/normen/norms")) {
        return new Response(JSON.stringify(SAMPLE_DATA.norms), { status: 200 });
      }
      if (url.endsWith("/api/normen/series")) {
        return new Response(JSON.stringify(SAMPLE_DATA.series), {
          status: 200,
        });
      }
      if (url.endsWith("/api/team/profiles")) {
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

  it("ersetzt leere oder unvollständige Daten-Tafeln durch einen Spruch derselben Größe", () => {
    const emptyFresh = {
      id: "fresh" as const,
      format: "s" as const,
      tone: "neon" as const,
      isData: true as const,
      ibsoId: "   ",
      title: "",
      copyText: "",
    };
    const emptyMdm = {
      id: "mdm" as const,
      format: "m" as const,
      tone: "orange" as const,
      isData: true as const,
      employee: { name: "", count: 0, slug: "", photo: "" },
    };
    const emptyFrei = {
      id: "frei" as const,
      format: "m" as const,
      tone: "accent" as const,
      isData: true as const,
      seriesCode: 1100,
      freeCount: 0,
    };

    expect(hasTafelEntryData(emptyFresh)).toBe(false);
    expect(hasTafelEntryData(emptyMdm)).toBe(false);
    expect(hasTafelEntryData(emptyFrei)).toBe(false);

    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA);
    const fallbackS = resolveTafelEntryOrFallback(emptyFresh, catalog.s, "lkw");
    expect(fallbackS.format).toBe("s");
    expect(fallbackS.isData).toBe(false);
    expect(fallbackS.id).toBe("drink");

    const fallbackM = resolveTafelEntryOrFallback(emptyMdm, catalog.m);
    expect(fallbackM.format).toBe("m");
    expect(fallbackM.isData).toBe(false);

    // Norm mit leerem Titel/Kennung wird von latestNorm übersprungen.
    expect(
      latestNorm([
        {
          id: 99,
          number: 1199,
          part: 0,
          ibsoId: "",
          seriesCode: 1100,
          title: "   ",
          blueprintName: "",
          createdById: null,
          createdByName: "",
          createdBy: null,
          createdAt: "2026-12-07T12:00:00.000Z",
        },
      ]),
    ).toBeNull();
  });

  it("mischt beigesteuerte 24-h-Tafeln (S/M/L) und Ranglisten-Daten-Tafeln ein und blendet abgelaufene aus", () => {
    const contributions: ContributedTafel[] = [
      {
        kind: "custom",
        id: "coins:tafel:1",
        format: "s",
        text: "Kleine Durchsage",
        buyerName: "Tom",
        design: { color: "green", pattern: "stripes", icon: "star" },
        expiresAt: "2026-12-08T12:00:00.000Z",
        href: "/muenztafel",
      },
      {
        kind: "custom",
        id: "coins:tafel:2",
        format: "m",
        text: "Abgelaufene M-Tafel",
        buyerName: "Grill",
        design: { color: "alert", pattern: "dots", icon: "flame" },
        expiresAt: "2026-12-07T11:59:59.000Z",
        href: "/muenztafel",
      },
      {
        kind: "ranking",
        id: "coins:rangliste",
        format: "l",
        kicker: "Münztafel",
        title: "Coin-Rangliste",
        rows: [
          { rank: 1, name: "Grill", value: "90 Coins", slug: "grill" },
          { rank: 2, name: "Tom", value: "30 Coins", slug: "tom" },
        ],
        href: "/muenztafel",
      },
    ];

    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
      now: SAMPLE_DATE,
      availableRoutes: new Set(["/", "/ui", "/muenztafel"]),
      contributions,
    });

    expect(catalog.s[0]?.id).toBe("contrib:coins:tafel:1");
    expect(
      catalog.m.some((entry) => entry.id === "contrib:coins:tafel:2"),
    ).toBe(false);
    expect(catalog.l[0]?.id).toBe("contrib:coins:rangliste");

    const laufband = buildLaufbandItems(catalog);
    expect(laufband.map((item) => item.id).slice(0, 2)).toEqual([
      "contrib:coins:tafel:1",
      "contrib:coins:rangliste",
    ]);
    expect(laufband[1]?.text).toContain("#1 Grill (90 Coins)");
    expect(laufband[1]?.text).toContain("#2 Tom (30 Coins)");

    // Nach Ablauf der 24 Stunden verschwindet auch die S-Tafel.
    const expiredCatalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
      now: new Date("2026-12-08T12:00:01.000Z"),
      availableRoutes: new Set(["/", "/ui", "/muenztafel"]),
      contributions,
    });
    expect(
      expiredCatalog.s.some((entry) => entry.id === "contrib:coins:tafel:1"),
    ).toBe(false);
  });
});

describe("Gag-Tafeln Teil 3 (#190): Katalog und Rotation", () => {
  const NEW_M = ["normiert", "kekse", "galaxie", "muenzhandel"];
  const NEW_L = ["weihnacht", "gruender"];

  it("führt die sechs neuen IDs im richtigen Format und ohne Daten", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, { now: SAMPLE_DATE });
    for (const id of NEW_M) {
      const entry = catalog.m.find((e) => e.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.isData).toBe(false);
      expect(ALL_TAFEL_IDS).toContain(id);
    }
    for (const id of NEW_L) {
      const entry = catalog.l.find((e) => e.id === id);
      expect(entry, id).toBeDefined();
      expect(entry?.isData).toBe(false);
      expect(ALL_TAFEL_IDS).toContain(id);
    }
    expect(catalog.s.map((e) => e.id)).toEqual(["lkw", "drink", "flxwdns"]);
    expect(catalog.m).toHaveLength(11);
    expect(catalog.l).toHaveLength(11);
    expect(ALL_TAFEL_IDS).toHaveLength(29);
  });

  it("gibt den Wortlaut jeder neuen Tafel Zeichen für Zeichen als Laufband-Text wieder", () => {
    const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, { now: SAMPLE_DATE });
    const items = buildLaufbandItems(catalog);
    const expected = {
      normiert:
        "NORMPRÜFUNG Bei genormten Gebäuden sagen wir: „Das voll okay!“",
      weihnacht:
        "WEIHNACHTSANGELEGENHEITEN Für alle weihnachtlichen Angelegenheiten wende dich bitten Grill Grell Groll aka Shmaden Shmugi aka John Mosin aka Madlynn aka oder so aka Ooobeeermaaat Gyeeelll",
      kekse: "KEKSVERLUST Lost some cookies, no worries I've lost10",
      gruender:
        "EHRENTAFEL Ehre gebührt dem Gründungsmitglied Schlononius Lostius Grillus dem 14. fr fr no cap dem Wahnsinnigen fr und Kannibalen fr no cap fr dem 3.",
      galaxie:
        "LAGEBERICHT GALAXIE Die ganze Galaxie steht hinter der IBSO außer „die gRüNen“",
      muenzhandel:
        "IBSO COINS Komm in die Gruppe und trade deine IBSO Coins Coming soon",
    } as const;
    for (const [id, text] of Object.entries(expected)) {
      const item = items.find((i) => i.id === id);
      expect(item, id).toBeDefined();
      expect(`${item?.kicker} ${item?.text}`, id).toBe(text);
      expect(gagTafelText(id as keyof typeof expected), id).toBe(text);
    }
  });

  it("wechselt je Format ohne Wiederholung am gleichen Platz und zeigt alle neuen Tafeln", () => {
    const catalog = buildTafelnByFormat(SAMPLE_DATA, {
      now: SAMPLE_DATE,
      pickSeriesIndex: () => 0,
      availableRoutes: FULL_ROUTES,
    });
    for (const format of ["s", "m", "l"] as const) {
      const list = catalog[format];
      let left: TafelEntryId | null = null;
      let right: TafelEntryId | null = null;
      const seen = new Set<string>();
      for (let step = 0; step < list.length * 3; step++) {
        const nextLeft = selectTafelForSlot(list, step, right, left);
        expect(nextLeft?.id, `${format} links ${step}`).not.toBe(left);
        left = nextLeft?.id ?? null;
        const nextRight = selectTafelForSlot(list, step + 3, left, right);
        expect(nextRight?.id, `${format} rechts ${step}`).not.toBe(right);
        expect(nextRight?.id, `${format} Partner ${step}`).not.toBe(left);
        right = nextRight?.id ?? null;
        if (left) seen.add(left);
        if (right) seen.add(right);
      }
      expect(seen.size, format).toBe(list.length);
    }
  });
});
