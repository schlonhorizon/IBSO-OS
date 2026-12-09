import type { ReactNode } from "react";
import { Avatar, MeterBar, Panel } from "../../ui";
import {
  formatNumber,
  formatShare,
  ProgressRing,
  SeriesSwatch,
  useChartUid,
} from "../../ui/charts";
import type { PlayerStats } from "./derive";
import { type Assignment, GameNameNote, identityName } from "./player-identity";

export interface PlayerCardProps {
  player: PlayerStats;
  /** Serienton des Spielers; derselbe wie in Ring und Stapelbalken. */
  tone: number;
  /** Alle stehenden Gebäude, Grundlage für den Anteil. */
  buildingsTotal: number;
  areasTotal: number;
  adaTotal: number;
  /** Minispiel-Punkte und Platz, falls der Spieler in der Rangliste steht. */
  points?: number;
  rank?: number;
  /** Zugeordnetes IBSO-Profil; der Spielname bleibt als Zusatz. */
  assignment?: Assignment;
  /** Zuordnungsauswahl, nur für Admins übergeben. */
  assign?: ReactNode;
}

function Progress({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <div className="flex min-w-0 items-baseline justify-between gap-[var(--space-1)] text-sm">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {formatNumber(value)} von {formatNumber(max)}
        </span>
      </div>
      <MeterBar
        value={value}
        max={Math.max(1, max)}
        accent="blue"
        ariaLabel={`${label}: ${formatNumber(value)} von ${formatNumber(max)}`}
      />
    </div>
  );
}

/** Karte je Spieler: Ring mit Anteil an allen Gebäuden, Gebiete, ADA-Meldungen, Minispiel. */
export function PlayerCard({
  player,
  tone,
  buildingsTotal,
  areasTotal,
  adaTotal,
  points,
  rank,
  assignment,
  assign,
}: PlayerCardProps) {
  const uid = useChartUid();
  return (
    <Panel
      accent="orange"
      className="grid min-w-0 content-start gap-[var(--space-2)] p-[var(--space-2)]"
    >
      <div className="flex min-w-0 items-center gap-[var(--space-1)]">
        <SeriesSwatch uid={uid} tone={tone} />
        {assignment?.profile && (
          <Avatar
            src={assignment.profile.photo}
            alt=""
            fallback={assignment.profile.name}
            size="sm"
          />
        )}
        <div className="grid min-w-0">
          <h3 className="min-w-0 wrap-anywhere text-lg font-extrabold font-wide">
            {identityName(player, assignment)}
          </h3>
          <GameNameNote player={player} assignment={assignment} />
        </div>
      </div>
      {assign}
      <ProgressRing
        label="Anteil an allen Gebäuden"
        value={player.buildingTotal}
        max={Math.max(1, buildingsTotal)}
        unit="Gebäude"
        centerText={formatShare(player.buildingTotal, buildingsTotal)}
        tone={tone}
      />
      <Progress
        label="Besuchte Gebiete"
        value={player.visitedAreas.length}
        max={areasTotal}
      />
      <Progress
        label="ADA-Meldungen"
        value={player.adaMessages.length}
        max={adaTotal}
      />
      <dl className="grid grid-cols-2 gap-[var(--space-1)] text-sm">
        <div className="min-w-0">
          <dt className="text-xs uppercase tracking-[0.08em] text-fg-dim">
            Gebäude
          </dt>
          <dd className="font-mono text-lg font-bold tabular-nums">
            {formatNumber(player.buildingTotal)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs uppercase tracking-[0.08em] text-fg-dim">
            Minispiel
          </dt>
          <dd className="font-mono text-lg font-bold tabular-nums">
            {points === undefined
              ? "–"
              : `${formatNumber(points)} Punkte${rank ? ` · Platz ${rank}` : ""}`}
          </dd>
        </div>
      </dl>
    </Panel>
  );
}
