import type { ArchivedSave } from "./api";
import { sinkSummary, sum, TOTALS } from "./derive";
import { type Assignment, identityName } from "./player-identity";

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
      sink: Number(sinkSummary(stats.sinkPoints).total),
      milestones: Math.min(
        snapshot?.hubMilestones?.length ?? 0,
        TOTALS.milestones,
      ),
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

export { formatSigned as signed } from "../../ui/charts";

/** Beginn des Kalendermonats von `now` (Ortszeit) in Millisekunden. */
export function monthStartMs(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
}

/** Beginn des Folgemonats von `now` (Ortszeit) in Millisekunden. */
export function nextMonthStartMs(now: Date) {
  return new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
}

export interface MonthPair<T extends { id: number; savedAt: string }> {
  latest: T;
  baseline: T;
}

/**
 * Die zwei Stände für den Monatsvergleich: der neueste Stand und der Ausgangsstand
 * (letzter Stand vor Monatsbeginn, sonst der älteste Stand des Monats). `null`, wenn
 * der neueste Stand nicht im laufenden Monat liegt oder nur ein Stand vergleichbar ist.
 */
export function pickMonthPair<T extends { id: number; savedAt: string }>(
  entries: ReadonlyArray<T>,
  now: Date,
): MonthPair<T> | null {
  const start = monthStartMs(now);
  const end = nextMonthStartMs(now);
  const newestFirst = [...entries].sort(
    (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt) || b.id - a.id,
  );
  const latest = newestFirst.find((entry) => Date.parse(entry.savedAt) < end);
  if (!latest || Date.parse(latest.savedAt) < start) return null;
  const before = newestFirst.find((entry) => Date.parse(entry.savedAt) < start);
  const baseline =
    before ??
    newestFirst.filter((entry) => Date.parse(entry.savedAt) >= start).at(-1);
  if (!baseline || baseline.id === latest.id) return null;
  return { latest, baseline };
}

export interface DemolitionMaster {
  slug: string;
  name: string;
  photo: string;
  count: number;
}

/**
 * Abrissmeister des Monats: größter Zuwachs der Abrisse je Spieler mit Profil
 * zwischen Ausgangs- und neuestem Stand. Regel bei Gleichstand an der Spitze:
 * keine Auszeichnung (`null`). Ebenso ohne Statistik, ohne Spieler in beiden
 * Ständen oder bei einem Zuwachs von 0 oder weniger.
 */
export function demolitionMaster(
  baseline: Pick<ArchivedSave, "stats" | "assignments">,
  latest: Pick<ArchivedSave, "stats" | "assignments">,
): DemolitionMaster | null {
  if (!baseline.stats || !latest.stats) return null;
  const totals = (save: Pick<ArchivedSave, "stats" | "assignments">) => {
    const byId = new Map<
      number,
      { total: number; profile: NonNullable<Assignment["profile"]> | null }
    >();
    save.stats?.players.forEach((player, index) => {
      const assignment = save.assignments?.[index];
      if (assignment?.playerId == null) return;
      const entry = byId.get(assignment.playerId) ?? {
        total: 0,
        profile: assignment.profile,
      };
      entry.total += sum(player.dismantled);
      byId.set(assignment.playerId, entry);
    });
    return byId;
  };
  const before = totals(baseline);
  const gains: DemolitionMaster[] = [];
  for (const [playerId, now] of totals(latest)) {
    const start = before.get(playerId);
    if (!start || !now.profile) continue;
    gains.push({
      slug: now.profile.slug,
      name: now.profile.name,
      photo: now.profile.photo,
      count: now.total - start.total,
    });
  }
  const ranked = gains
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);
  const [top, second] = ranked;
  if (!top || second?.count === top.count) return null;
  return top;
}
