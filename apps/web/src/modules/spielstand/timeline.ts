import type { ArchivedSave } from "./api";
import { sum } from "./derive";
import { identityName } from "./player-identity";

/** Schlüssel für Spieler ohne Zuordnung zu einem Konto. */
export const UNASSIGNED_KEY = "unassigned";

export interface TimelinePoint {
  id: number;
  savedAt: string;
  time: number;
  phase: number;
  tier: number;
  built: number;
  dismantled: number;
  sink: number;
  milestones: number;
  mam: number;
  machines: number;
  /** Gebäude je Spieler (Schlüssel: Konto-Hash oder Spielname) plus „ohne Zuordnung“. */
  players: Record<string, number>;
  /** Summe aller Spieler und der nicht zugeordneten Gebäude. */
  buildings: number;
}

export interface TimelineData {
  points: TimelinePoint[];
  /** Anzeigenamen; Profilname (#110), sonst Spielname. Neuester Stand gewinnt. */
  names: Record<string, string>;
  /** Spieler in stabiler Reihenfolge (Reihenfolge des ersten Auftretens). */
  playerKeys: string[];
  /** Stände im Archiv ohne Statistik (nicht im Verlauf). */
  skipped: number;
}

export type Metric = Exclude<
  keyof TimelinePoint,
  "id" | "savedAt" | "time" | "players"
>;

/** „GP_Project_Assembly_Phase_2“ → 2; ohne Phase 0. */
export function phaseNumber(phase: string | null | undefined) {
  const match = /(\d+)$/.exec(phase ?? "");
  return match ? Number(match[1]) : 0;
}

/** Messpunkte aus Archivständen, aufsteigend nach Speicherzeitpunkt (nicht nach Upload). */
export function buildTimeline(
  saves: ReadonlyArray<ArchivedSave>,
): TimelineData {
  const sorted = [...saves].sort(
    (a, b) => Date.parse(a.savedAt) - Date.parse(b.savedAt) || a.id - b.id,
  );
  const names: Record<string, string> = {};
  const playerKeys: string[] = [];
  const points: TimelinePoint[] = [];
  let skipped = 0;
  for (const save of sorted) {
    const stats = save.stats;
    if (!stats) {
      skipped += 1;
      continue;
    }
    const players: Record<string, number> = {};
    stats.players.forEach((player, index) => {
      const key = player.accountKey ?? player.name;
      players[key] = (players[key] ?? 0) + player.buildingTotal;
      names[key] = identityName(player, save.assignments?.[index]);
      if (!playerKeys.includes(key)) playerKeys.push(key);
    });
    players[UNASSIGNED_KEY] = sum(stats.unassignedBuildings);
    const snapshot = save.snapshot;
    points.push({
      id: save.id,
      savedAt: save.savedAt,
      time: Date.parse(save.savedAt),
      phase: phaseNumber(snapshot?.phase),
      tier: snapshot?.highestPurchasedTier ?? 0,
      built: sum(stats.built),
      dismantled: sum(stats.dismantled),
      sink: Number(stats.sinkPoints[0] ?? 0),
      milestones: snapshot?.hubMilestones?.length ?? 0,
      mam: snapshot?.mamNodes?.length ?? 0,
      machines: sum(stats.machines),
      players,
      buildings: Object.values(players).reduce((a, b) => a + b, 0),
    });
  }
  return { points, names, playerKeys, skipped };
}

export interface Interval {
  from: TimelinePoint;
  to: TimelinePoint;
  /** Veränderung der Gebäude je Spieler (negativ bei Abriss). */
  players: Record<string, number>;
  total: number;
}

/** Zuwachs je Zeitraum zwischen zwei benachbarten Messpunkten. */
export function intervals(points: ReadonlyArray<TimelinePoint>): Interval[] {
  return points.slice(1).map((to, index) => {
    const from = points[index] as TimelinePoint;
    const players: Record<string, number> = {};
    for (const key of new Set([
      ...Object.keys(from.players),
      ...Object.keys(to.players),
    ]))
      players[key] = (to.players[key] ?? 0) - (from.players[key] ?? 0);
    return { from, to, players, total: to.buildings - from.buildings };
  });
}

export interface Change {
  index: number;
  kind: "phase" | "tier";
  from: number;
  to: number;
}

/** Wechsel von Phase oder Tier zwischen zwei Messpunkten (Index = der neuere Punkt). */
export function changes(points: ReadonlyArray<TimelinePoint>): Change[] {
  const result: Change[] = [];
  points.forEach((point, index) => {
    const before = points[index - 1];
    if (!before) return;
    if (point.phase !== before.phase)
      result.push({
        index,
        kind: "phase",
        from: before.phase,
        to: point.phase,
      });
    if (point.tier !== before.tier)
      result.push({ index, kind: "tier", from: before.tier, to: point.tier });
  });
  return result;
}

/** Vorzeichen immer sichtbar; Minus als echtes Minuszeichen. */
export function signed(value: number) {
  const text = new Intl.NumberFormat("de-DE").format(Math.abs(value));
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : "±0";
}
