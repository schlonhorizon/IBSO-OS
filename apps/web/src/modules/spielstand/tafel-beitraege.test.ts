import { describe, expect, it } from "vitest";
import type { ArchivedSave } from "./api";
import { killsTotal, unassignedTotal } from "./derive";
import { stats as baseStats, makeSave } from "./fixture";
import { buildSpielstandTafeln } from "./tafel-beitraege";
import { demolitionMaster, pickMonthPair } from "./timeline";

const at = (month: number, day: number) =>
  new Date(2026, month, day, 12).toISOString();
const NOW = new Date(2026, 11, 15, 12);

function withDemolitions(
  id: number,
  savedAt: string,
  perPlayer: number[],
  profiles: Array<{ slug: string; name: string } | null> = [
    { slug: "anna", name: "Anna" },
    { slug: "ben", name: "Ben" },
    null,
    null,
  ],
): ArchivedSave {
  return makeSave(id, {
    savedAt,
    stats: {
      ...baseStats,
      players: baseStats.players.map((player, index) => ({
        ...player,
        dismantled: { Build_Wall_C: perPlayer[index] ?? 0 },
      })),
    },
    assignments: baseStats.players.map((_, index) => {
      const profile = profiles[index];
      return {
        playerId: profile ? index + 1 : null,
        profile: profile
          ? { ...profile, photo: `/team/${profile.slug}.jpg` }
          : null,
      };
    }),
  } as Partial<ArchivedSave>);
}

describe("Weltzähler", () => {
  it("summiert herrenlose Bauwerke und Kreaturen", () => {
    expect(unassignedTotal(baseStats)).toBe(500);
    expect(killsTotal(baseStats)).toBe(35);
  });
});

describe("pickMonthPair", () => {
  const entries = [
    { id: 1, savedAt: at(10, 28) },
    { id: 2, savedAt: at(10, 30) },
    { id: 3, savedAt: at(11, 3) },
    { id: 4, savedAt: at(11, 10) },
  ];

  it("nimmt den letzten Stand vor Monatsbeginn als Ausgang", () => {
    expect(pickMonthPair(entries, NOW)).toEqual({
      latest: entries[3],
      baseline: entries[1],
    });
  });

  it("zählt einen Stand genau zum Monatsbeginn zum neuen Monat", () => {
    const first = { id: 5, savedAt: new Date(2026, 11, 1).toISOString() };
    expect(pickMonthPair([entries[0], first], NOW)).toEqual({
      latest: first,
      baseline: entries[0],
    });
  });

  it("nimmt ohne Stand vor dem Monat den ältesten Stand des Monats", () => {
    expect(pickMonthPair(entries.slice(2), NOW)).toEqual({
      latest: entries[3],
      baseline: entries[2],
    });
  });

  it("liefert null bei nur einem Stand", () => {
    expect(pickMonthPair([entries[3]], NOW)).toBeNull();
  });

  it("liefert null, wenn der neueste Stand nicht im laufenden Monat liegt", () => {
    expect(pickMonthPair(entries.slice(0, 2), NOW)).toBeNull();
    expect(pickMonthPair([], NOW)).toBeNull();
  });
});

describe("demolitionMaster", () => {
  const before = withDemolitions(1, at(10, 30), [100, 50, 7, 0]);

  it("wählt den größten Zuwachs je Spieler mit Profil", () => {
    const after = withDemolitions(2, at(11, 10), [130, 90, 500, 0]);
    expect(demolitionMaster(before, after)).toEqual({
      slug: "ben",
      name: "Ben",
      photo: "/team/ben.jpg",
      count: 40,
    });
  });

  it("lässt Spieler ohne Profil aus, auch mit größtem Zuwachs", () => {
    const after = withDemolitions(2, at(11, 10), [100, 50, 900, 0]);
    expect(demolitionMaster(before, after)).toBeNull();
  });

  it("zeichnet bei Gleichstand an der Spitze niemanden aus", () => {
    const after = withDemolitions(2, at(11, 10), [120, 70, 0, 0]);
    expect(demolitionMaster(before, after)).toBeNull();
  });

  it("ein Gleichstand hinter dem Sieger ändert nichts", () => {
    const three = [
      { slug: "anna", name: "Anna" },
      { slug: "ben", name: "Ben" },
      { slug: "cem", name: "Cem" },
      null,
    ];
    const b = withDemolitions(1, at(10, 30), [0, 0, 0, 0], three);
    const a = withDemolitions(2, at(11, 10), [5, 5, 30, 0], three);
    expect(demolitionMaster(b, a)?.name).toBe("Cem");
  });

  it("liefert null bei Zuwachs 0 und bei Rückgang", () => {
    expect(
      demolitionMaster(before, withDemolitions(2, at(11, 10), [100, 50, 7, 0])),
    ).toBeNull();
    expect(
      demolitionMaster(before, withDemolitions(2, at(11, 10), [90, 40, 0, 0])),
    ).toBeNull();
  });

  it("liefert null ohne Statistik oder ohne Spieler im Ausgangsstand", () => {
    const after = withDemolitions(2, at(11, 10), [130, 90, 0, 0]);
    expect(demolitionMaster({ ...before, stats: null }, after)).toBeNull();
    expect(demolitionMaster(before, { ...after, stats: null })).toBeNull();
    const nobody = withDemolitions(
      1,
      at(10, 30),
      [100, 50, 0, 0],
      [null, null, null, null],
    );
    expect(demolitionMaster(nobody, after)).toBeNull();
  });
});

describe("buildSpielstandTafeln", () => {
  const master = {
    slug: "ben",
    name: "Ben",
    photo: "/team/ben.jpg",
    count: 1234,
  };

  it("meldet alle drei Tafeln im Format m mit dem Wortlaut", () => {
    const [herrenlos, kreaturen, abriss] = buildSpielstandTafeln({
      unassigned: 500,
      kills: 35,
      master,
    });
    expect(herrenlos).toMatchObject({
      kind: "info",
      format: "m",
      kicker: "Herrenlose Bauwerke",
      title: "500 Bauwerke ohne Zuordnung.",
      text: "Wem gehören sie? Melden Sie sich.",
    });
    expect(kreaturen).toMatchObject({
      format: "m",
      title: "Heute schon getötet?",
      text: "So viele Kreaturen sind schon tot: 35",
      value: "35",
    });
    expect(abriss).toMatchObject({
      format: "m",
      kicker: "Abrissmeister des Monats",
      title: "Ben",
      avatar: "/team/ben.jpg",
      text: "1.234 Gebäude abgerissen",
    });
  });

  it("lässt leere Fälle weg", () => {
    expect(
      buildSpielstandTafeln({ unassigned: 0, kills: null, master: null }),
    ).toEqual([]);
    const ids = buildSpielstandTafeln({
      unassigned: null,
      kills: 0,
      master: null,
    }).map((e) => e.id);
    expect(ids).toEqual(["spielstand:kreaturen"]);
  });
});
