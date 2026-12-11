import { BarList, DonutChart, formatNumber, KpiTile } from "../../ui/charts";
import {
  buildingShares,
  type Stats,
  sum,
  toData,
  topWithOthers,
} from "./derive";
import { label } from "./labels";
import { SearchTable } from "./search-table";

export function BuildingsTab({ stats }: { stats: Stats }) {
  const standing = sum(stats.buildings) + sum(stats.unassignedBuildings);
  const types = toData(stats.buildings);
  const recipeRows = Object.entries(stats.machineRecipes).flatMap(
    ([machine, recipes]) =>
      Object.entries(recipes).map(([recipe, value]) => ({
        key: `${machine}:${recipe}`,
        label: `${label(machine)} · ${label(recipe)}`,
        value,
      })),
  );

  return (
    <div className="grid min-w-0 gap-[var(--space-4)]">
      <div className="grid min-w-0 grid-cols-2 gap-[var(--space-2)] lg:grid-cols-4">
        <KpiTile label="Stehende Gebäude" value={formatNumber(standing)} />
        <KpiTile
          label="Gebaut insgesamt"
          value={formatNumber(sum(stats.built))}
          accent="blue"
        />
        <KpiTile
          label="Abgerissen insgesamt"
          value={formatNumber(sum(stats.dismantled))}
          accent="neutral"
        />
        <KpiTile
          label="Stromkreise"
          value={formatNumber(stats.powerCircuits)}
          hint={`${formatNumber(stats.powerConsumers)} Verbraucher`}
        />
      </div>
      <div className="grid min-w-0 gap-[var(--space-3)] xl:grid-cols-2">
        <DonutChart
          title="Gebäude gesamt"
          data={buildingShares(stats)}
          centerLabel="Gebäude"
          unit="Gebäude"
        />
        <BarList
          title="Häufigste Bautypen"
          data={types.slice(0, 10)}
          unit="Anzahl"
        />
        <BarList
          title="Gebaut gegen abgerissen"
          data={[
            {
              id: "built",
              label: "Gebaut",
              value: sum(stats.built),
              tone: 0,
            },
            {
              id: "dismantled",
              label: "Abgerissen",
              value: sum(stats.dismantled),
              tone: 1,
            },
            {
              id: "standing",
              label: "Heute stehend",
              value: standing,
              tone: 2,
            },
          ]}
          unit="Bauteile"
        />
        <DonutChart
          title="Maschinen je Typ"
          data={topWithOthers(toData(stats.machines), 7)}
          centerLabel="Maschinen"
          unit="Maschinen"
        />
        <BarList
          title="Stromerzeuger je Typ"
          data={toData(stats.generators)}
          unit="Anzahl"
        />
        <BarList
          title="Fahrzeuge je Typ"
          data={toData(stats.vehicles)}
          unit="Anzahl"
        />
      </div>
      <div className="grid min-w-0 gap-[var(--space-3)] xl:grid-cols-2">
        <SearchTable
          title="Bautypen"
          labelHeader="Bautyp"
          rows={types.map((item) => ({
            key: item.id,
            label: item.label,
            value: item.value,
          }))}
        />
        <SearchTable
          title="Maschinen je Typ und Rezept"
          labelHeader="Maschine · Rezept"
          rows={recipeRows}
        />
      </div>
    </div>
  );
}
