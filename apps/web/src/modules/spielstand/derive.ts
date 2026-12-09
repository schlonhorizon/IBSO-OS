import { gameData } from "@ibso/shared/gamedata";
import type { ChartDatum } from "../../ui/charts";
import type { ArchivedSave } from "./api";
import { label } from "./labels";

export type Stats = NonNullable<ArchivedSave["stats"]>;
export type PlayerStats = Stats["players"][number];

/** Summen der Spielwelt (Satisfactory 1.x), Grundlage für die Fortschrittsanzeigen. */
export const WORLD_TOTALS = {
  somersloops: 106,
  mercerSpheres: 298,
  hardDrives: 118,
} as const;

export const TOTALS = {
  milestones: Object.values(gameData.schematics).filter(
    (schematic) => schematic.kind === "milestone",
  ).length,
  mamNodes: Object.values(gameData.schematics).filter(
    (schematic) => schematic.kind === "mam",
  ).length,
  alternateRecipes: Object.values(gameData.recipes).filter(
    (recipe) => recipe.alternate,
  ).length,
  hardDriveSchematics: Object.values(gameData.schematics).filter(
    (schematic) => schematic.kind === "hardDriveReward",
  ).length,
  phases: Object.keys(gameData.phases).length,
  tiers: 9,
};

export const UNASSIGNED_ID = "unassigned";
export const OTHERS_ID = "others";

export type ArchiveEntry = { id: number; savedAt: string };

/** Neuester Stand zuerst, nach Speicherzeitpunkt (nicht nach Upload). */
export function sortArchive<T extends ArchiveEntry>(saves: ReadonlyArray<T>) {
  return [...saves].sort(
    (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt) || b.id - a.id,
  );
}

export const sum = (counts: Record<string, number>) =>
  Object.values(counts).reduce((total, value) => total + value, 0);

/** Zählwerte als Diagrammdaten: absteigend, mit Anzeigenamen. */
export function toData(
  counts: Record<string, number>,
  tone?: (id: string) => ChartDatum["tone"],
): ChartDatum[] {
  return Object.entries(counts)
    .filter(([, value]) => value > 0)
    .sort(([a, x], [b, y]) => y - x || label(a).localeCompare(label(b), "de"))
    .map(([id, value]) => ({ id, label: label(id), value, tone: tone?.(id) }));
}

/** Die größten `limit` Einträge, der Rest als „Sonstige“ (nur wenn vorhanden). */
export function topWithOthers(
  data: ReadonlyArray<ChartDatum>,
  limit: number,
): ChartDatum[] {
  if (data.length <= limit) return [...data];
  const rest = data.slice(limit);
  return [
    ...data.slice(0, limit),
    {
      id: OTHERS_ID,
      label: `Sonstige (${rest.length} Typen)`,
      value: rest.reduce((total, item) => total + item.value, 0),
      tone: "neutral",
    },
  ];
}

/** Aufsummierte Rezeptzahlen je Maschine. */
export function machineRecipeTotals(
  machineRecipes: Record<string, Record<string, number>>,
) {
  return Object.fromEntries(
    Object.entries(machineRecipes).map(([machine, recipes]) => [
      machine,
      sum(recipes),
    ]),
  );
}

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

/** „vor 3 Tagen“ o. Ä. und ob der Stand auffällig alt ist (Upload nach Sitzung fehlt). */
export function saveAge(savedAt: string, now = Date.now()) {
  const ms = Math.max(0, now - Date.parse(savedAt));
  const unit = (n: number, one: string, many: string) =>
    `vor ${n} ${n === 1 ? one : many}`;
  const text =
    ms < hour
      ? "vor weniger als einer Stunde"
      : ms < day
        ? unit(Math.floor(ms / hour), "Stunde", "Stunden")
        : unit(Math.floor(ms / day), "Tag", "Tagen");
  return { text, stale: ms >= 3 * day, days: Math.floor(ms / day) };
}

/** Gebäude je Spieler für Ring und Karten; „ohne Zuordnung“ als eigenes neutrales Segment. */
export function buildingShares(stats: Stats): ChartDatum[] {
  const players = stats.players.map<ChartDatum>((player, index) => ({
    id: `player-${index}`,
    label: player.name,
    value: player.buildingTotal,
    tone: index,
  }));
  return [
    ...players,
    {
      id: UNASSIGNED_ID,
      label: "ohne Zuordnung",
      value: sum(stats.unassignedBuildings),
      tone: "neutral",
    },
  ];
}

/** Anzahl eigener Gegenstände (z. B. besuchte Gebiete) über alle Spieler, ohne Doppelungen. */
export function unionCount(lists: ReadonlyArray<ReadonlyArray<string>>) {
  return new Set(lists.flat()).size;
}
