import { describe, expect, it } from "vitest";
import type { ArchivedSave } from "./api";
import { stats as baseStats, makeSave } from "./fixture";
import {
  buildTimeline,
  intervals,
  phaseNumber,
  signed,
  UNASSIGNED_KEY,
} from "./timeline";

const withPlayers = (totals: number[], unassigned: number) => ({
  ...baseStats,
  unassignedBuildings: { Build_Foundation_8x4_01_C: unassigned },
  players: baseStats.players.map((player, index) => ({
    ...player,
    buildingTotal: totals[index] ?? 0,
  })),
});

const first = makeSave(1, {
  savedAt: "2026-12-01T18:00:00.000Z",
  stats: withPlayers([100, 50, 30, 0], 20),
});
const second = makeSave(2, {
  savedAt: "2026-12-05T18:00:00.000Z",
  snapshot: {
    ...makeSave(2).snapshot,
    phase: "GP_Project_Assembly_Phase_3",
    highestPurchasedTier: 7,
  },
  stats: withPlayers([160, 40, 30, 5], 20),
  assignments: [
    { playerId: 1, profile: { slug: "anna", name: "Anna", photo: null } },
    { playerId: null, profile: null },
    { playerId: null, profile: null },
    { playerId: null, profile: null },
  ],
} as Partial<ArchivedSave>);

describe("Zeitverlauf", () => {
  it("ordnet nach Speicherzeitpunkt, nicht nach Upload", () => {
    const { points } = buildTimeline([second, first]);
    expect(points.map((point) => point.id)).toEqual([1, 2]);
  });

  it("berechnet Zuwachs je Spieler zwischen zwei Ständen passend zu den Summen", () => {
    const { points } = buildTimeline([first, second]);
    expect(points.map((point) => point.buildings)).toEqual([200, 255]);
    const [interval] = intervals(points);
    const growth = Object.values(interval?.players ?? {}).reduce(
      (a, b) => a + b,
      0,
    );
    expect(growth).toBe(interval?.total);
    expect(interval?.total).toBe(55);
    expect(Object.values(interval?.players ?? {})).toEqual([60, -10, 0, 5, 0]);
    expect(interval?.players[UNASSIGNED_KEY]).toBe(0);
  });

  it("zeigt Rückgang statt ihn zu glätten", () => {
    const { points } = buildTimeline([first, second]);
    const [interval] = intervals(points);
    const [, b] = Object.keys(interval?.players ?? {});
    expect(interval?.players[b as string]).toBe(-10);
    expect(signed(-10)).toBe("−10");
    expect(signed(5)).toBe("+5");
    expect(signed(0)).toBe("±0");
  });

  it("nimmt Profilnamen aus der Zuordnung, sonst den Spielnamen", () => {
    const { names, playerKeys } = buildTimeline([first, second]);
    expect(names[playerKeys[0] as string]).toBe("Anna");
    expect(names[playerKeys[1] as string]).toBe("Spieler B");
  });

  it("liest Phase und Tier je Messpunkt für die Stufenlinie", () => {
    const { points } = buildTimeline([first, second]);
    expect(points.map((point) => [point.phase, point.tier])).toEqual([
      [2, 6],
      [3, 7],
    ]);
    expect(phaseNumber("GP_Project_Assembly_Phase_3")).toBe(3);
    expect(phaseNumber(null)).toBe(0);
  });

  it("überspringt Stände ohne Statistik", () => {
    const data = buildTimeline([first, makeSave(3, { stats: null })]);
    expect(data.points).toHaveLength(1);
    expect(data.skipped).toBe(1);
  });
});
