import type { TeamMember } from "@ibso/shared";
import { Link } from "react-router";
import { Avatar, Panel, PanelHeader, PanelTitle } from "../../../ui";
import { normMatchesMember, normsForMember, type TeamNorm } from "../api";

export interface TeamStatsProps {
  members: readonly TeamMember[];
  norms: readonly TeamNorm[];
}

export function TeamStats({ members, norms }: TeamStatsProps) {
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
          {norms.length} {norms.length === 1 ? "Norm" : "Normen"} gesamt
        </span>
      </PanelHeader>

      <ol className="divide-y divide-line-soft border-[length:var(--border)] border-line bg-bg">
        {rows.map((row, index) => {
          const widthPct = Math.round((row.total / maxCount) * 1000) / 10;
          return (
            <li
              key={row.member.slug}
              className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[36px_240px_minmax(0,1fr)_80px]"
            >
              <span className="font-mono text-base font-bold text-accent tabular-nums">
                {index + 1}
              </span>

              <Link
                to={`/profil/${row.member.slug}`}
                className="flex min-w-0 items-center gap-3 font-extrabold font-wide text-fg no-underline hover:text-accent hover:no-underline"
              >
                <Avatar
                  src={row.member.photo}
                  alt={row.member.name}
                  size="md"
                  highlight={row.member.isFun}
                />
                <span className="min-w-0 truncate">{row.member.name}</span>
              </Link>

              <div className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto">
                <svg
                  viewBox="0 0 100 18"
                  preserveAspectRatio="none"
                  className="block h-4 w-full border border-line-soft bg-surface-2"
                  aria-hidden="true"
                >
                  {widthPct > 0 && (
                    <rect
                      x="0"
                      y="0"
                      width={widthPct}
                      height="18"
                      className={row.member.isFun ? "fill-blue" : "fill-orange"}
                    />
                  )}
                </svg>
              </div>

              <span className="text-right font-mono text-lg font-bold text-fg tabular-nums">
                {row.total}
              </span>
            </li>
          );
        })}

        {unassignedCount > 0 && (
          <li className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 text-fg-faint md:grid-cols-[36px_240px_minmax(0,1fr)_80px]">
            <span className="font-mono text-base font-bold">–</span>
            <span className="min-w-0 truncate text-sm font-semibold">
              Ohne / andere Autoren
            </span>
            <div className="col-span-2 col-start-2 md:col-span-1 md:col-start-auto">
              <svg
                viewBox="0 0 100 18"
                preserveAspectRatio="none"
                className="block h-4 w-full border border-line-soft bg-surface-2"
                aria-hidden="true"
              >
                <rect
                  x="0"
                  y="0"
                  width={Math.round((unassignedCount / maxCount) * 1000) / 10}
                  height="18"
                  className="fill-fg-faint"
                />
              </svg>
            </div>
            <span className="text-right font-mono text-lg font-bold tabular-nums">
              {unassignedCount}
            </span>
          </li>
        )}
      </ol>

      {norms.length === 0 && (
        <p className="mt-3 font-mono text-xs text-fg-faint">
          Noch keine Normen aus dem Normen-Modul vorhanden – Werte aktualisieren
          sich automatisch, sobald Normen angelegt sind.
        </p>
      )}
    </Panel>
  );
}
