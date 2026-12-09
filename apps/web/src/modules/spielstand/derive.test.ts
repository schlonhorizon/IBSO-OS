import { describe, expect, it } from "vitest";
import {
  buildingShares,
  saveAge,
  sortArchive,
  toData,
  topWithOthers,
} from "./derive";
import { stats } from "./fixture";

describe("sortArchive", () => {
  it("sortiert nach Speicherzeitpunkt statt nach Upload-Reihenfolge", () => {
    const sorted = sortArchive([
      { id: 3, savedAt: "2026-11-01T00:00:00Z" },
      { id: 1, savedAt: "2026-12-07T00:00:00Z" },
      { id: 2, savedAt: "2026-12-01T00:00:00Z" },
    ]);
    expect(sorted.map((save) => save.id)).toEqual([1, 2, 3]);
  });
});

describe("saveAge", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("nennt Tage und Stunden", () => {
    expect(saveAge("2026-12-09T12:00:00Z", now)).toMatchObject({
      text: "vor 1 Tag",
      stale: false,
    });
    expect(saveAge("2026-12-10T09:00:00Z", now).text).toBe("vor 3 Stunden");
    expect(saveAge("2026-12-10T11:50:00Z", now).text).toBe(
      "vor weniger als einer Stunde",
    );
  });
  it("markiert Stände ab drei Tagen als auffällig", () => {
    expect(saveAge("2026-12-07T12:00:00Z", now)).toMatchObject({
      text: "vor 3 Tagen",
      stale: true,
      days: 3,
    });
  });
});

describe("Auswertung", () => {
  it("fasst Gebäude je Spieler mit eigenem neutralem Segment ohne Zuordnung zusammen", () => {
    const shares = buildingShares(stats);
    expect(shares).toHaveLength(5);
    expect(shares.at(-1)).toMatchObject({
      id: "unassigned",
      value: 500,
      tone: "neutral",
    });
    expect(shares[0]).toMatchObject({ label: "Spieler A", tone: 0 });
  });

  it("zeigt die größten Einträge und fasst den Rest zusammen", () => {
    const data = toData(stats.buildings);
    const top = topWithOthers(data, 2);
    expect(top).toHaveLength(3);
    expect(top.at(-1)?.value).toBe(900 + 120);
    expect(topWithOthers(data, 10)).toHaveLength(4);
  });
});
