import { describe, expect, it } from "vitest";
import type { ArchivedSave } from "./api";
import { stats as baseStats, makeSave } from "./fixture";
import { playDelta, playHours, progressOf, sessionDiff } from "./report";

const withPlayers = (totals: number[], sink: string) => ({
  ...baseStats,
  sinkPoints: [sink, "1000"],
  unassignedBuildings: { Build_Foundation_8x4_01_C: 20 },
  players: baseStats.players.map((player, index) => ({
    ...player,
    buildingTotal: totals[index] ?? 0,
  })),
});

const older = makeSave(1, {
  savedAt: "2026-12-01T18:00:00.000Z",
  playDurationSeconds: 3600 * 40,
  stats: withPlayers([100, 50, 30, 0], "5000"),
});
const newer = makeSave(2, {
  savedAt: "2026-12-05T18:00:00.000Z",
  playDurationSeconds: 3600 * 44 + 60 * 12,
  snapshot: {
    ...makeSave(2).snapshot,
    hubMilestones: Array.from({ length: 36 }, (_, i) => `S_${i}_C`),
    mamNodes: Array.from({ length: 58 }, (_, i) => `R_${i}_C`),
  },
  stats: withPlayers([160, 40, 30, 5], "7500"),
  assignments: [
    { playerId: 1, profile: { slug: "anna", name: "Anna", photo: null } },
    { playerId: null, profile: null },
    { playerId: null, profile: null },
    { playerId: null, profile: null },
  ],
} as Partial<ArchivedSave>);

describe("Unterschied seit der letzten Sitzung", () => {
  it("vergleicht die zwei jüngsten Stände, unabhängig von der Reihenfolge", () => {
    const oldest = makeSave(0, { savedAt: "2026-11-01T00:00:00.000Z" });
    const diff = sessionDiff([newer, oldest, older]);
    expect(diff?.from.id).toBe(1);
    expect(diff?.to.id).toBe(2);
    expect(diff).toMatchObject({
      buildings: 55,
      milestones: 3,
      mam: 3,
      sink: 2500,
      playSeconds: 3600 * 4 + 60 * 12,
    });
    expect(diff?.topPlayer).toEqual({ name: "Anna", buildings: 60 });
  });

  it("liefert ohne zweiten Stand nichts", () => {
    expect(sessionDiff([older])).toBeNull();
    expect(sessionDiff([])).toBeNull();
  });

  it("liefert nichts, wenn ein Stand keine Statistik hat", () => {
    expect(sessionDiff([older, { ...newer, stats: null }])).toBeNull();
  });

  it("nennt keinen Spieler ohne Zuwachs", () => {
    const same = { ...newer, stats: older.stats };
    expect(sessionDiff([older, same])?.topPlayer).toBeNull();
  });
});

describe("Fortschritt", () => {
  it("entspricht den Zahlen der Spielstand-Seite", () => {
    expect(progressOf(newer)).toMatchObject({
      phase: 2,
      milestones: 36,
      milestonesMax: 48,
      highestTier: 6,
      playDurationSeconds: 3600 * 44 + 720,
    });
  });
});

describe("Formatierung", () => {
  it("zeigt Spielzeit-Zuwachs mit Vorzeichen", () => {
    expect(playDelta(3600 * 4 + 720)).toBe("+4 h 12 min");
    expect(playDelta(1800)).toBe("+30 min");
    expect(playDelta(0)).toBe("±0 min");
  });
  it("rundet Stunden für die Kachel ab", () => {
    expect(playHours(3600 * 45 + 3599)).toBe("45 h");
  });
});
