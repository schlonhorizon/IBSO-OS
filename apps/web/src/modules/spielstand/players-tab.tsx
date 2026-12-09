import { Avatar, Panel, PanelTitle } from "../../ui";
import { BarList, formatNumber, StackedBar } from "../../ui/charts";
import { type Stats, sum, toData, unionCount } from "./derive";
import { label } from "./labels";
import { PlayerAssign } from "./player-assign";
import { PlayerCard } from "./player-card";
import { type Assignment, GameNameNote, identityName } from "./player-identity";

const TOP_TYPES = 6;

export function PlayersTab({
  stats,
  assignments = [],
  canAssign = false,
}: {
  stats: Stats;
  /** Parallel zu `stats.players`: zugeordnetes Profil je Spieler. */
  assignments?: ReadonlyArray<Assignment>;
  canAssign?: boolean;
}) {
  const { players, leaderboard } = stats;
  if (players.length === 0)
    return (
      <p className="text-fg-dim">
        In diesem Spielstand wurden keine Spieler erfasst.
      </p>
    );

  const buildingsTotal =
    players.reduce((total, player) => total + player.buildingTotal, 0) +
    sum(stats.unassignedBuildings);
  const areasTotal = Math.max(
    stats.visitedAreas.length,
    unionCount(players.map((player) => player.visitedAreas)),
  );
  const adaTotal = unionCount(players.map((player) => player.adaMessages));

  // Die häufigsten Bautypen über alle Spieler, der Rest als „Sonstige“.
  const typeTotals: Record<string, number> = {};
  for (const player of players)
    for (const [id, count] of Object.entries(player.buildings))
      typeTotals[id] = (typeTotals[id] ?? 0) + count;
  const topTypes = toData(typeTotals)
    .slice(0, TOP_TYPES)
    .map((item) => item.id);

  const shown = (name: string) => {
    const index = players.findIndex((player) => player.name === name);
    const player = players[index];
    return player ? identityName(player, assignments[index]) : name;
  };
  const ranking = [...leaderboard].sort((a, b) => b.points - a.points);
  const rankOf = (name: string) => {
    const index = ranking.findIndex((entry) => entry.name === name);
    return index < 0 ? undefined : index + 1;
  };
  const pointsOf = (name: string) =>
    ranking.find((entry) => entry.name === name)?.points;

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <div className="grid min-w-0 gap-[var(--space-2)] sm:grid-cols-2 xl:grid-cols-4">
        {players.map((player, index) => (
          <PlayerCard
            key={player.accountKey ?? `${player.name}-${index}`}
            player={player}
            tone={index}
            buildingsTotal={buildingsTotal}
            areasTotal={areasTotal}
            adaTotal={adaTotal}
            points={pointsOf(player.name)}
            rank={rankOf(player.name)}
            assignment={assignments[index]}
            assign={
              canAssign && (
                <PlayerAssign
                  playerName={player.name}
                  assignment={assignments[index]}
                />
              )
            }
          />
        ))}
      </div>
      <StackedBar
        title="Gebäude je Bautyp im Spielervergleich"
        unit="Gebäude"
        rows={players.map((player, index) => {
          const rest = Object.entries(player.buildings)
            .filter(([id]) => !topTypes.includes(id))
            .reduce((total, [, count]) => total + count, 0);
          return {
            id: player.accountKey ?? `${player.name}-${index}`,
            label: identityName(player, assignments[index]),
            segments: [
              ...topTypes.map((id) => ({
                id,
                label: label(id),
                value: player.buildings[id] ?? 0,
              })),
              {
                id: "others",
                label: "Sonstige",
                value: rest,
                tone: "neutral" as const,
              },
            ],
          };
        })}
      />
      <div className="grid min-w-0 gap-[var(--space-2)] xl:grid-cols-2">
        <BarList
          title="Rangliste Minispiel"
          unit="Punkte"
          data={ranking.map((entry, index) => ({
            id: `${index}-${entry.name}`,
            label: `${index + 1}. ${shown(entry.name)}`,
            value: entry.points,
            tone: Math.max(
              0,
              players.findIndex((player) => player.name === entry.name),
            ),
          }))}
        />
        <Panel className="grid min-w-0 content-start gap-[var(--space-1)] p-[var(--space-2)]">
          <PanelTitle>Spielervergleich</PanelTitle>
          <div className="min-w-0 overflow-x-auto">
            <table
              className="w-full min-w-[26rem] text-left text-sm"
              aria-label="Spielervergleich"
            >
              <thead>
                <tr className="text-xs uppercase tracking-[0.08em] text-fg-dim">
                  <th scope="col" className="py-1">
                    Spieler
                  </th>
                  <th scope="col" className="py-1 text-right">
                    Gebäude
                  </th>
                  <th scope="col" className="py-1 text-right">
                    Gebiete
                  </th>
                  <th scope="col" className="py-1 text-right">
                    ADA
                  </th>
                  <th scope="col" className="py-1 text-right">
                    Punkte
                  </th>
                </tr>
              </thead>
              <tbody>
                {players.map((player, index) => (
                  <tr
                    key={player.accountKey ?? `${player.name}-${index}`}
                    className="border-t border-line-soft"
                  >
                    <th
                      scope="row"
                      className="wrap-anywhere py-1 pr-[var(--space-1)] font-normal"
                    >
                      <span className="flex min-w-0 items-center gap-[var(--space-1)]">
                        {assignments[index]?.profile && (
                          <Avatar
                            src={assignments[index]?.profile?.photo}
                            alt=""
                            fallback={assignments[index]?.profile?.name}
                            size="xs"
                          />
                        )}
                        <span className="grid min-w-0">
                          {identityName(player, assignments[index])}
                          <GameNameNote
                            player={player}
                            assignment={assignments[index]}
                          />
                        </span>
                      </span>
                    </th>
                    {[
                      player.buildingTotal,
                      player.visitedAreas.length,
                      player.adaMessages.length,
                      pointsOf(player.name),
                    ].map((value, column) => (
                      <td
                        // biome-ignore lint/suspicious/noArrayIndexKey: feste Spaltenreihenfolge
                        key={column}
                        className="py-1 text-right font-mono tabular-nums"
                      >
                        {value === undefined ? "–" : formatNumber(value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
