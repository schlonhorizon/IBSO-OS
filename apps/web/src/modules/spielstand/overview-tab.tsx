import { gameData } from "@ibso/shared/gamedata";
import { formatPlayTime } from "../../core/savegame/format";
import { Panel, PanelTitle } from "../../ui";
import { KpiTile, ProgressRing, StepBar } from "../../ui/charts";
import type { ArchivedSave } from "./api";
import { TOTALS } from "./derive";

const numbers = new Intl.NumberFormat("de-DE");

function steps(count: number, first = 1) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index + first),
    label: String(index + first),
  }));
}

/** Nächste volle Hunderterstufe als Ziel des Rings (die Sink-Stufentabelle liegt nicht vor). */
export function nextHundred(level: number) {
  return (Math.floor(level / 100) + 1) * 100;
}

export function OverviewTab({ save }: { save: ArchivedSave }) {
  const { snapshot, stats } = save;
  const phase = snapshot.phase
    ? (gameData.phases[snapshot.phase]?.number ?? 0)
    : 0;

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <div className="grid min-w-0 gap-[var(--space-2)] lg:grid-cols-2">
        <Panel className="grid min-w-0 content-start gap-[var(--space-2)] p-[var(--space-2)]">
          <PanelTitle>Raumaufzug und HUB</PanelTitle>
          <StepBar
            label="Abgeschlossene Phase"
            steps={steps(TOTALS.phases)}
            reached={phase}
          />
          <StepBar
            label="Höchste gekaufte HUB-Stufe"
            steps={steps(TOTALS.tiers)}
            reached={snapshot.highestPurchasedTier}
          />
          <p className="text-sm text-fg-dim">
            Verfügbar bis Stufe {snapshot.highestAvailableTier}.
          </p>
        </Panel>
        <Panel className="grid min-w-0 content-start gap-[var(--space-2)] p-[var(--space-2)]">
          <PanelTitle>AWESOME Sink</PanelTitle>
          {stats && stats.sinkLevels.length > 0 ? (
            <div className="grid grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2">
              {stats.sinkLevels.map((level, index) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: Kanäle sind positionsbasiert
                  key={index}
                  className="grid min-w-0 justify-items-center gap-1"
                >
                  <ProgressRing
                    label={`Sink-Stufe Kanal ${index + 1}`}
                    value={level}
                    max={nextHundred(level)}
                    unit="bis zur nächsten Hunderterstufe"
                    centerText={`Stufe ${level}`}
                    tone={index === 0 ? 0 : 1}
                  />
                  <span className="font-mono text-xs tabular-nums text-fg-dim">
                    {numbers.format(BigInt(stats.sinkPoints[index] ?? "0"))}{" "}
                    Punkte
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-fg-dim">
              Für diesen Spielstand liegen keine Sink-Werte vor.
            </p>
          )}
        </Panel>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2 lg:grid-cols-3">
        <KpiTile
          label="Spielzeit"
          value={formatPlayTime(save.playDurationSeconds)}
          accent="blue"
        />
        <KpiTile
          label="HUB-Meilensteine"
          value={snapshot.hubMilestones.length}
          progress={{
            value: snapshot.hubMilestones.length,
            max: TOTALS.milestones,
          }}
        />
        <KpiTile
          label="MAM-Knoten"
          value={snapshot.mamNodes.length}
          progress={{ value: snapshot.mamNodes.length, max: TOTALS.mamNodes }}
        />
        <KpiTile
          label="Festplatten erforscht"
          value={snapshot.hardDriveSchematics.length}
          progress={{
            value: snapshot.hardDriveSchematics.length,
            max: TOTALS.hardDriveSchematics,
          }}
          accent="neutral"
        />
        <KpiTile
          label="Alternativrezepte"
          value={snapshot.alternateRecipes.length}
          progress={{
            value: snapshot.alternateRecipes.length,
            max: TOTALS.alternateRecipes,
          }}
          accent="blue"
        />
        <KpiTile
          label="Sitzung"
          value={save.sessionName}
          hint={`Hochgeladen von ${save.uploaderName}`}
          accent="neutral"
        />
      </div>
    </div>
  );
}
