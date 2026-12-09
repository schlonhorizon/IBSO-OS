import { BarList, formatNumber, KpiTile } from "../../ui/charts";
import { type Stats, sum, toData, topWithOthers, WORLD_TOTALS } from "./derive";
import { label } from "./labels";
import { SearchTable } from "./search-table";

// Schneckenfarben: Blau und Gelb und Violett entsprechen den Serientönen 2, 4 und 5.
const slugs = [
  { id: "Desc_Crystal_C", tone: 1 },
  { id: "Desc_Crystal_mk2_C", tone: 3 },
  { id: "Desc_Crystal_mk3_C", tone: 4 },
];

export function CollectTab({ stats }: { stats: Stats }) {
  const picked = (id: string) => stats.pickedUp[id] ?? 0;
  const crafted = toData(stats.crafted);
  const kills = toData(stats.kills);

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <div className="grid min-w-0 grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2 lg:grid-cols-3">
        <KpiTile
          label="Somersloops"
          value={picked("Desc_WAT1_C")}
          progress={{
            value: picked("Desc_WAT1_C"),
            max: WORLD_TOTALS.somersloops,
          }}
        />
        <KpiTile
          label="Mercer-Sphären"
          value={picked("Desc_WAT2_C")}
          progress={{
            value: picked("Desc_WAT2_C"),
            max: WORLD_TOTALS.mercerSpheres,
          }}
          accent="blue"
        />
        <KpiTile
          label="Festplatten"
          value={picked("Desc_HardDrive_C")}
          progress={{
            value: picked("Desc_HardDrive_C"),
            max: WORLD_TOTALS.hardDrives,
          }}
          accent="neutral"
        />
        <KpiTile
          label="Erledigte Kreaturen"
          value={formatNumber(sum(stats.kills))}
          hint={`${kills.length} Arten`}
        />
        <KpiTile
          label="Verbrauchte Nüsse"
          value={formatNumber(stats.nutsConsumed)}
          accent="blue"
        />
        <KpiTile
          label="Geplünderte Absturzstellen"
          value={formatNumber(stats.lootedDropPods)}
          hint={`${stats.pendingHardDrives} Festplatten warten auf Rezeptwahl`}
          accent="neutral"
        />
      </div>
      <div className="grid min-w-0 gap-[var(--space-2)] xl:grid-cols-2">
        <BarList
          title="Energieschnecken je Farbe"
          data={slugs.map(({ id, tone }) => ({
            id,
            label: label(id),
            value: picked(id),
            tone,
          }))}
          unit="Schnecken"
        />
        <BarList title="Erledigte Kreaturen" data={kills} unit="Kills" />
        <BarList
          title="Von Hand hergestellte Teile"
          data={topWithOthers(crafted, 8)}
          unit="Stück"
        />
        <BarList
          title="Aufgehobenes (ohne Sammelobjekte)"
          data={toData(
            Object.fromEntries(
              Object.entries(stats.pickedUp).filter(
                ([id]) =>
                  !slugs.some((slug) => slug.id === id) &&
                  !["Desc_WAT1_C", "Desc_WAT2_C", "Desc_HardDrive_C"].includes(
                    id,
                  ),
              ),
            ),
          ).slice(0, 8)}
          unit="Stück"
        />
      </div>
      <div className="grid min-w-0 gap-[var(--space-2)] xl:grid-cols-2">
        <SearchTable
          title="Hergestellte Teile"
          labelHeader="Teil"
          valueHeader="Stück"
          rows={crafted.map(({ id, label: name, value }) => ({
            key: id,
            label: name,
            value,
          }))}
        />
        <SearchTable
          title="Aufgehobene Gegenstände"
          labelHeader="Gegenstand"
          valueHeader="Stück"
          rows={toData(stats.pickedUp).map(({ id, label: name, value }) => ({
            key: id,
            label: name,
            value,
          }))}
        />
      </div>
    </div>
  );
}
