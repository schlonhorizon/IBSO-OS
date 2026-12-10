import { gameData } from "@ibso/shared/gamedata";
import type { ReactNode } from "react";
import { formatPlayTime, saveDateTime } from "../../core/savegame/format";
import { Avatar, Panel, PanelTitle } from "../../ui";
import type { ArchivedSave } from "./api";
import { sinkSummary } from "./derive";
import { collectibles, label } from "./labels";
import { GameNameNote, identityName } from "./player-identity";

type TableRow = [label: string, value: ReactNode, key?: string];

const numbers = new Intl.NumberFormat("de-DE");

function Table({
  title,
  rows,
  columns = ["Eintrag", "Wert"],
}: {
  title: string;
  rows: TableRow[];
  columns?: [string, string];
}) {
  return (
    <Panel className="grid min-w-0 gap-[var(--space-1)] p-[var(--space-2)]">
      <PanelTitle>{title}</PanelTitle>
      {rows.length === 0 ? (
        <p className="text-sm text-fg-dim">Keine Einträge.</p>
      ) : (
        <table
          className="w-full table-fixed text-left text-sm"
          aria-label={title}
        >
          <thead>
            <tr>
              {columns.map((column) => (
                <th scope="col" key={column}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([entry, value, key]) => (
              <tr
                key={key ?? entry}
                className="border-t border-line-soft align-top"
              >
                <th
                  scope="row"
                  className="wrap-anywhere py-[var(--space-1)] pr-[var(--space-1)] font-normal"
                >
                  {entry}
                </th>
                <td className="wrap-anywhere py-[var(--space-1)]">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function sinkRows(sinkPoints: ReadonlyArray<string>): TableRow[] {
  const sink = sinkSummary(sinkPoints);
  return [
    ["Sink-Punkte gesamt", numbers.format(sink.total)],
    ["Teile", numbers.format(sink.parts)],
    ["Alien-DNA", numbers.format(sink.alienDna)],
  ];
}

function rowsOfCounts(counts: Record<string, number>): TableRow[] {
  return Object.entries(counts)
    .sort(([a, x], [b, y]) => y - x || label(a).localeCompare(label(b), "de"))
    .map(([id, count]) => [label(id), numbers.format(count), id]);
}

function rowsOfRecipes(
  counts: Record<string, Record<string, number>>,
): TableRow[] {
  return Object.entries(counts).flatMap(([machine, recipes]) =>
    rowsOfCounts(recipes).map<TableRow>(([recipe, count, key]) => [
      `${label(machine)} · ${recipe}`,
      count,
      `${machine}:${key}`,
    ]),
  );
}

function rowsOfIds(ids: string[]): TableRow[] {
  return ids.map((id) => [label(id), id, id]);
}

export function SaveDetails({ save }: { save: ArchivedSave }) {
  const { snapshot, stats } = save;
  const shown = (name: string) => {
    const index = stats?.players.findIndex((player) => player.name === name);
    const player = index === undefined ? undefined : stats?.players[index];
    return player && index !== undefined
      ? identityName(player, save.assignments[index])
      : name;
  };
  const phase = snapshot.phase
    ? gameData.phases[snapshot.phase]?.number
    : undefined;

  return (
    <>
      <Table
        title="Spielstand und Fortschritt"
        rows={[
          [
            "Spielstand vom",
            <time key="savedAt" dateTime={save.savedAt}>
              {saveDateTime.format(new Date(save.savedAt))}
            </time>,
          ],
          ["Sitzung", save.sessionName],
          ["Spielzeit", formatPlayTime(save.playDurationSeconds)],
          ["Hochgeladen von", save.uploaderName],
          [
            "Hochgeladen am",
            <time key="uploadedAt" dateTime={save.uploadedAt}>
              {saveDateTime.format(new Date(save.uploadedAt))}
            </time>,
          ],
          ["SHA-256", save.fileHash ?? "Für Altbestand nicht erfasst"],
          ["Abgeschlossene Phase", phase ?? "Keine"],
          ["Höchste HUB-Stufe gekauft", snapshot.highestPurchasedTier],
          ["Höchste HUB-Stufe verfügbar", snapshot.highestAvailableTier],
          ["HUB-Meilensteine", snapshot.hubMilestones.length],
          ["MAM-Knoten", snapshot.mamNodes.length],
          ["Alternativrezepte", snapshot.alternateRecipes.length],
        ]}
      />
      {(
        [
          ["HUB-Meilensteine", snapshot.hubMilestones],
          ["MAM-Knoten", snapshot.mamNodes],
          ["Alternativrezepte", snapshot.alternateRecipes],
          ["Erforschte Festplatten-Schematics", snapshot.hardDriveSchematics],
        ] as const
      ).map(([title, ids]) => (
        <Table
          key={title}
          title={title}
          columns={["Name", "Spielschlüssel"]}
          rows={rowsOfIds(ids)}
        />
      ))}
      {!stats ? (
        <p>Für diesen Altbestand wurde keine Statistik erfasst.</p>
      ) : (
        <>
          <Table
            title="Weltstatistik"
            rows={[
              ["Stromkreise", stats.powerCircuits],
              ["Komponenten mit Zielverbrauch", stats.powerConsumers],
              [
                "Komponenten mit dynamischer Erzeugungskapazität",
                stats.dynamicPowerProducers,
              ],
              ["Verbrauchte Nüsse", stats.nutsConsumed],
              [
                "Geplünderte Absturzstellen laut Fundliste",
                stats.lootedDropPods,
              ],
              [
                "Absturzstellen mit Plünderungsmarkierung",
                stats.dropPodsWithLootFlag,
              ],
              [
                "Festplatten mit ausstehender Rezeptwahl",
                stats.pendingHardDrives,
              ],
              ["Entfernte Sammelobjekte", stats.destroyedPickups],
              ["Rohstoffbrocken", stats.resourceDeposits],
              ["Geleerte Rohstoffbrocken", stats.emptiedDeposits],
              ...Object.keys(collectibles).map((id): [string, number] => [
                label(id),
                stats.pickedUp[id] ?? 0,
              ]),
            ]}
          />
          <Table title="AWESOME Sink" rows={sinkRows(stats.sinkPoints)} />
          {(
            [
              ["Maschinen nach Typ", stats.machines],
              ["Stromerzeuger nach Typ", stats.generators],
              ["Fahrzeuge nach Typ", stats.vehicles],
              ["Stehende Gebäude nach Typ", stats.buildings],
              ["Stehende Gebäude ohne Zuordnung", stats.unassignedBuildings],
              ["Gebaut nach Typ", stats.built],
              ["Abgerissen nach Typ", stats.dismantled],
              ["Von Hand hergestellt", stats.crafted],
              ["Aufgehobene Gegenstände", stats.pickedUp],
              ["Erledigte Kreaturen", stats.kills],
            ] as const
          ).map(([title, counts]) => (
            <Table
              key={title}
              title={title}
              columns={["Typ", "Anzahl"]}
              rows={rowsOfCounts(counts)}
            />
          ))}
          <Table
            title="Maschinen nach Typ und Rezept"
            columns={["Maschine · Rezept", "Anzahl"]}
            rows={rowsOfRecipes(stats.machineRecipes)}
          />
          {(
            [
              ["Besuchte Gebiete", stats.visitedAreas],
              ["Entdeckte Gegenstände", stats.discoveredItems],
              ["Freigeschaltete MAM-Bäume", stats.researchTrees],
            ] as const
          ).map(([title, ids]) => (
            <Table
              key={title}
              title={title}
              columns={["Name", "Spielschlüssel"]}
              rows={rowsOfIds(ids)}
            />
          ))}
          <Table
            title="Minispiel-Rangliste"
            columns={["Spieler", "Punkte"]}
            rows={stats.leaderboard.map(({ name, points }) => [
              shown(name),
              numbers.format(points),
            ])}
          />
          {stats.players.map((player, index) => (
            <section
              key={player.accountKey ?? index}
              className="grid min-w-0 gap-[var(--space-1)]"
            >
              <div className="flex min-w-0 items-center gap-[var(--space-1)]">
                {save.assignments[index]?.profile && (
                  <Avatar
                    src={save.assignments[index]?.profile?.photo}
                    alt=""
                    fallback={save.assignments[index]?.profile?.name}
                    size="sm"
                  />
                )}
                <div className="grid min-w-0">
                  <h3 className="wrap-anywhere text-lg font-bold">
                    {identityName(player, save.assignments[index])}
                  </h3>
                  <GameNameNote
                    player={player}
                    assignment={save.assignments[index]}
                  />
                </div>
              </div>
              <Table
                title="Stehende Gebäude"
                columns={["Bautyp", "Anzahl"]}
                rows={[
                  ["Gesamt", numbers.format(player.buildingTotal)],
                  ...rowsOfCounts(player.buildings),
                ]}
              />
              <Table
                title="Maschinen nach Ersteller und Rezept"
                columns={["Maschine · Rezept", "Anzahl"]}
                rows={rowsOfRecipes(player.machineRecipes)}
              />
              {(
                [
                  ["Gebaut (zugeordnet)", player.built],
                  ["Abgerissen (zugeordnet)", player.dismantled],
                  ["Von Hand hergestellt (zugeordnet)", player.crafted],
                  ["Aufgehoben (zugeordnet)", player.pickedUp],
                  ["Fahrzeuge mit Besitzer", player.ownedVehicles],
                ] as const
              ).map(([title, counts]) => (
                <Table
                  key={title}
                  title={title}
                  columns={["Typ", "Anzahl"]}
                  rows={rowsOfCounts(counts)}
                />
              ))}
              {(
                [
                  ["Besuchte Gebiete", player.visitedAreas],
                  ["Abgespielte ADA-Meldungen", player.adaMessages],
                  ["Favorisierte Shop-Einträge", player.favoriteSchematics],
                ] as const
              ).map(([title, ids]) => (
                <Table
                  key={title}
                  title={title}
                  columns={["Name", "Spielschlüssel"]}
                  rows={rowsOfIds(ids)}
                />
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}
