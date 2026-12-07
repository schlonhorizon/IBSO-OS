import type { TeamMember } from "@ibso/shared";
import { Link } from "react-router";
import {
  Avatar,
  ErrorState,
  MeterBar,
  Panel,
  PanelHeader,
  PanelTitle,
} from "../../../ui";
import { normMatchesMember, normsForMember, type TeamNorm } from "../api";

export interface TeamStatsProps {
  members: readonly TeamMember[];
  norms: readonly TeamNorm[];
  normsError?: Error | null;
  onRetryNorms?: () => void;
}

export function TeamStats({
  members,
  norms,
  normsError = null,
  onRetryNorms,
}: TeamStatsProps) {
  const rows = members
    .map((member) => ({
      member,
      total: normsForMember(norms, member).length,
    }))
    .sort((a, b) => b.total - a.total || a.member.id - b.member.id);

  const unassignedCount = norms.filter(
    (norm) => !members.some((member) => normMatchesMember(norm, member)),
  ).length;

  const maxCount = Math.max(
    1,
    unassignedCount,
    ...rows.map((row) => row.total),
  );

  return (
    <Panel accent="orange" aria-label="Statistik: Normen je Mitarbeiter">
      <PanelHeader>
        <PanelTitle>Normen je Mitarbeiter</PanelTitle>
        <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
          {normsError
            ? "Normenabruf gestört"
            : `${norms.length} ${norms.length === 1 ? "Norm" : "Normen"} gesamt`}
        </span>
      </PanelHeader>

      {normsError ? (
        <ErrorState
          title="Normenstatistik nicht verfügbar"
          message={normsError.message}
          onRetry={onRetryNorms}
        />
      ) : (
        <>
          <ol className="divide-y divide-line-soft border-[length:var(--border)] border-line bg-bg">
            {rows.map((row, index) => (
              <li
                key={row.member.slug}
                className="grid grid-cols-[var(--space-3)_minmax(0,1fr)_auto] items-center gap-x-[var(--space-2)] gap-y-[var(--space-1)] px-[var(--space-2)] py-[var(--space-2)] md:grid-cols-[var(--space-4)_240px_minmax(0,1fr)_var(--space-8)]"
              >
                <span className="font-mono text-base font-bold text-accent tabular-nums">
                  {index + 1}
                </span>

                <Link
                  to={`/profil/${row.member.slug}`}
                  className="flex min-w-0 items-center gap-[var(--space-2)] font-extrabold font-wide text-fg no-underline hover:text-accent hover:no-underline"
                >
                  <Avatar
                    src={row.member.photo}
                    alt={row.member.name}
                    size="md"
                    highlight={row.member.isFun}
                  />
                  <span className="min-w-0 truncate">{row.member.name}</span>
                </Link>

                <MeterBar
                  value={row.total}
                  max={maxCount}
                  accent={row.member.isFun ? "blue" : "orange"}
                  ariaLabel={`${row.member.name}: ${row.total} von ${maxCount} Normen`}
                  className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto"
                />

                <span className="text-right font-mono text-lg font-bold text-fg tabular-nums">
                  {row.total}
                </span>
              </li>
            ))}

            {unassignedCount > 0 && (
              <li className="grid grid-cols-[var(--space-3)_minmax(0,1fr)_auto] items-center gap-x-[var(--space-2)] gap-y-[var(--space-1)] px-[var(--space-2)] py-[var(--space-2)] text-fg-faint md:grid-cols-[var(--space-4)_240px_minmax(0,1fr)_var(--space-8)]">
                <span className="font-mono text-base font-bold">–</span>
                <span className="min-w-0 truncate text-sm font-semibold">
                  Ohne / andere Autoren
                </span>
                <MeterBar
                  value={unassignedCount}
                  max={maxCount}
                  accent="neutral"
                  ariaLabel={`Ohne oder andere Autoren: ${unassignedCount} von ${maxCount} Normen`}
                  className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto"
                />
                <span className="text-right font-mono text-lg font-bold tabular-nums">
                  {unassignedCount}
                </span>
              </li>
            )}
          </ol>

          {norms.length === 0 && (
            <p className="mt-[var(--space-2)] font-mono text-xs text-fg-faint">
              Noch keine Normen aus dem Normen-Modul vorhanden – Werte
              aktualisieren sich automatisch, sobald Normen angelegt sind.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}
