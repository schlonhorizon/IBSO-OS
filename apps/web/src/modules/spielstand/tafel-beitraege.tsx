import { type ContributedTafel, normalizeTafelInfo } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo } from "react";
import { useRegisterTafelContributions } from "../../core/tafel-slot";
import { formatNumber } from "../../ui/charts";
import { archiveKey, fetchArchive, fetchSave } from "./api";
import { killsTotal, sortArchive, unassignedTotal } from "./derive";
import {
  type DemolitionMaster,
  demolitionMaster,
  nextMonthStartMs,
  pickMonthPair,
} from "./timeline";

const SOURCE_ID = "spielstand";
const staleTime = 60_000;

function useSave(id: number | undefined) {
  return useQuery({
    queryKey: [...archiveKey, String(id)],
    queryFn: ({ signal }) => fetchSave(String(id), signal),
    enabled: id !== undefined,
    staleTime,
    retry: false,
  });
}

/** Baut die drei Daten-Tafeln aus den Werten des Archivs; fehlende Werte ergeben keine Tafel. */
export function buildSpielstandTafeln(input: {
  unassigned: number | null;
  kills: number | null;
  master: DemolitionMaster | null;
  masterExpiresAt?: string;
}): ContributedTafel[] {
  const list: (ContributedTafel | null)[] = [];
  if (input.unassigned !== null && input.unassigned > 0)
    list.push(
      normalizeTafelInfo({
        id: "spielstand:herrenlos",
        sourceId: SOURCE_ID,
        format: "m",
        tone: "alert",
        kicker: "Herrenlose Bauwerke",
        title: `${formatNumber(input.unassigned)} Bauwerke ohne Zuordnung.`,
        text: "Wem gehören sie? Melden Sie sich.",
        href: "/spielstand",
      }),
    );
  if (input.kills !== null)
    list.push(
      normalizeTafelInfo({
        id: "spielstand:kreaturen",
        sourceId: SOURCE_ID,
        format: "m",
        tone: "green",
        kicker: "Kreaturen",
        title: "Heute schon getötet?",
        text: `So viele Kreaturen sind schon tot: ${formatNumber(input.kills)}`,
        value: formatNumber(input.kills),
        href: "/spielstand",
      }),
    );
  if (input.master)
    list.push(
      normalizeTafelInfo({
        id: "spielstand:abrissmeister",
        sourceId: SOURCE_ID,
        format: "m",
        tone: "orange",
        kicker: "Abrissmeister des Monats",
        title: input.master.name,
        text: `${formatNumber(input.master.count)} Gebäude abgerissen`,
        avatar: input.master.photo,
        href: `/profil/${input.master.slug}`,
        expiresAt: input.masterExpiresAt,
      }),
    );
  return list.filter((entry): entry is ContributedTafel => entry !== null);
}

/** Meldet die Spielstand-Tafeln beim Kern-Slot an (ohne Import aus `tafeln`). */
export function SpielstandTafelProvider({ children }: { children: ReactNode }) {
  const archive = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
    staleTime,
    retry: false,
  });
  const entries = archive.data;
  const newestId = entries ? sortArchive(entries)[0]?.id : undefined;
  const pair = useMemo(
    () => (entries ? pickMonthPair(entries, new Date()) : null),
    [entries],
  );
  const latest = useSave(newestId);
  const baseline = useSave(pair?.baseline.id);
  const pairLatest = useSave(pair?.latest.id);

  const master = useMemo(
    () =>
      baseline.data && pairLatest.data
        ? demolitionMaster(baseline.data, pairLatest.data)
        : null,
    [baseline.data, pairLatest.data],
  );
  const stats = latest.data?.stats;
  const unassigned = stats ? unassignedTotal(stats) : null;
  const kills = stats ? killsTotal(stats) : null;
  const tafeln = useMemo(
    () =>
      buildSpielstandTafeln({
        unassigned,
        kills,
        master,
        masterExpiresAt: new Date(nextMonthStartMs(new Date())).toISOString(),
      }),
    [unassigned, kills, master],
  );
  useRegisterTafelContributions(SOURCE_ID, tafeln);
  return children;
}
