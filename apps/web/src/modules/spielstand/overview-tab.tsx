import { gameData } from "@ibso/shared/gamedata";
import { formatPlayTime } from "../../core/savegame/format";
import { Panel, PanelTitle } from "../../ui";
import { KpiTile, StepBar } from "../../ui/charts";
import type { ArchivedSave } from "./api";
import { sinkSummary, TOTALS } from "./derive";

const numbers = new Intl.NumberFormat("de-DE");

function steps(count: number, first = 1) {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index + first),
    label: String(index + first),
  }));
}

export function OverviewTab({ save }: { save: ArchivedSave }) {
  const { snapshot, stats } = save;
  const phase = snapshot.phase
    ? (gameData.phases[snapshot.phase]?.number ?? 0)
    : 0;
  const milestones = Math.min(snapshot.hubMilestones.length, TOTALS.milestones);
  const sink = sinkSummary(stats?.sinkPoints ?? []);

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
          {stats && stats.sinkPoints.length > 0 ? (
            <KpiTile
              label="Sink-Punkte gesamt"
              value={numbers.format(sink.total)}
              hint={`Teile: ${numbers.format(sink.parts)} · Alien-DNA: ${numbers.format(sink.alienDna)}`}
            />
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
          value={milestones}
          progress={{
            value: milestones,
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
