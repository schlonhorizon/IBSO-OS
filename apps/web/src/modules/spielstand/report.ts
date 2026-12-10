import { gameData } from "@ibso/shared/gamedata";
import type { ArchivedSave } from "./api";
import { sortArchive, TOTALS } from "./derive";
import { buildTimeline, intervals, UNASSIGNED_KEY } from "./timeline";

export interface SessionDiff {
  from: { id: number; savedAt: string };
  to: { id: number; savedAt: string };
  buildings: number;
  milestones: number;
  mam: number;
  sink: number;
  /** Sekunden Spielzeit zwischen den beiden Ständen. */
  playSeconds: number;
  /** Spieler mit den meisten neuen Gebäuden; nur bei positivem Zuwachs. */
  topPlayer: { name: string; buildings: number } | null;
}

/**
 * Unterschied zwischen den zwei jüngsten Ständen (nach Speicherzeitpunkt).
 * `null`, wenn weniger als zwei Stände mit Statistik vorliegen. Die Werte
 * stammen aus derselben Zeitreihe wie der Reiter „Zeitverlauf“.
 */
export function sessionDiff(
  saves: ReadonlyArray<ArchivedSave>,
): SessionDiff | null {
  const [newest, previous] = sortArchive(saves);
  if (!newest || !previous) return null;
  const data = buildTimeline([previous, newest]);
  const [interval] = intervals(data.points);
  if (!interval) return null;
  const { from, to } = interval;
  let topKey: string | null = null;
  for (const [key, value] of Object.entries(interval.players)) {
    if (key === UNASSIGNED_KEY || value <= 0) continue;
    if (topKey === null || value > (interval.players[topKey] ?? 0))
      topKey = key;
  }
  return {
    from: { id: from.id, savedAt: from.savedAt },
    to: { id: to.id, savedAt: to.savedAt },
    buildings: interval.total,
    milestones: to.milestones - from.milestones,
    mam: to.mam - from.mam,
    sink: to.sink - from.sink,
    playSeconds: newest.playDurationSeconds - previous.playDurationSeconds,
    topPlayer:
      topKey === null
        ? null
        : {
            name: data.names[topKey] ?? topKey,
            buildings: interval.players[topKey] ?? 0,
          },
  };
}

export interface Progress {
  phase: number;
  milestones: number;
  milestonesMax: number;
  highestTier: number;
  savedAt: string;
  playDurationSeconds: number;
}

/** Fortschritt des neuesten Stands; gleiche Zählweise wie der Überblick der Spielstand-Seite. */
export function progressOf(save: ArchivedSave): Progress {
  const { snapshot } = save;
  return {
    phase: snapshot.phase ? (gameData.phases[snapshot.phase]?.number ?? 0) : 0,
    milestones: Math.min(snapshot.hubMilestones.length, TOTALS.milestones),
    milestonesMax: TOTALS.milestones,
    highestTier: snapshot.highestPurchasedTier,
    savedAt: save.savedAt,
    playDurationSeconds: save.playDurationSeconds,
  };
}

/** „45 h“ für die Kachel (abgerundet). */
export function playHours(seconds: number) {
  return `${Math.floor(seconds / 3600)} h`;
}

/** Spielzeit-Zuwachs, z. B. „+4 h 12 min“; unter einer Stunde nur Minuten. */
export function playDelta(seconds: number) {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "−" : "±";
  const abs = Math.abs(seconds);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  return `${sign}${hours > 0 ? `${hours} h ` : ""}${minutes} min`;
}
