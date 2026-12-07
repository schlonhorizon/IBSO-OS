import { Link } from "react-router";
import {
  Badge,
  Card,
  cn,
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../../ui";
import {
  normsForMember,
  statusBadgeVariant,
  useTeamMembers,
  useTeamNorms,
} from "../api";
import { TeamStats } from "../components/team-stats";

export function TeamPage() {
  const membersQuery = useTeamMembers();
  const normsQuery = useTeamNorms();
  const members = membersQuery.data ?? [];
  const norms = normsQuery.data ?? [];

  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Personalabteilung
        </p>
        <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
          Das Team
        </h1>
        <p className="max-w-2xl text-base text-fg-dim">
          Alle IBSO-Mitarbeiter mit ihren Personalakten. Karte anklicken für
          Profil, Kennzahlen und Normen.
        </p>
      </header>

      {membersQuery.isPending && (
        <LoadingState label="Personalakten werden geladen …" />
      )}

      {membersQuery.isError && (
        <ErrorState
          title="Teamdaten nicht erreichbar"
          message={
            membersQuery.error instanceof Error
              ? membersQuery.error.message
              : "Die Mitarbeiterliste konnte nicht geladen werden."
          }
          onRetry={() => void membersQuery.refetch()}
        />
      )}

      {membersQuery.isSuccess && members.length === 0 && (
        <EmptyState
          title="Noch keine Mitarbeiter"
          description="Sobald Profile angelegt sind, erscheinen sie hier mit ihrer Akte."
        />
      )}

      {membersQuery.isSuccess && members.length > 0 && (
        <>
          <section aria-label="Mitarbeiterübersicht">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {members.map((member) => {
                const memberNorms = normsForMember(norms, member);
                const roleLabel =
                  member.title ||
                  (member.isFun ? "Spaßmitarbeiter" : "Mitarbeiter");

                return (
                  <Card
                    key={member.slug}
                    interactive
                    asChild
                    className="flex flex-col p-0"
                  >
                    <Link to={`/profil/${member.slug}`}>
                      <div className="aspect-square w-full overflow-hidden border-b-[length:var(--border)] border-line bg-surface-2">
                        <img
                          src={member.photo}
                          alt={member.name}
                          width={600}
                          height={600}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div
                        className={cn(
                          "relative flex flex-1 flex-col gap-2.5 px-5 py-4 pl-6 before:absolute before:inset-y-0 before:left-0 before:w-[var(--stripe)] before:content-['']",
                          member.isFun ? "before:bg-blue" : "before:bg-orange",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold uppercase tracking-[0.06em] text-accent">
                            {member.personnelNumber}
                          </span>
                          <Badge variant={statusBadgeVariant(member.status)}>
                            {member.status}
                          </Badge>
                        </div>

                        <div className="space-y-1">
                          <h2 className="wrap-anywhere text-xl font-black font-wide uppercase leading-tight text-fg">
                            {member.name}
                          </h2>
                          <p className="wrap-anywhere text-sm font-semibold text-fg-dim">
                            {roleLabel}
                          </p>
                        </div>

                        {member.isFun && (
                          <Badge variant="valid" className="self-start">
                            Spaßmitarbeiter
                          </Badge>
                        )}

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3 font-mono text-xs font-bold text-fg-dim">
                          <span>
                            {memberNorms.length}{" "}
                            {memberNorms.length === 1 ? "Norm" : "Normen"}
                          </span>
                          <span>Freigabe {member.clearanceLevel}/5</span>
                        </div>
                      </div>
                    </Link>
                  </Card>
                );
              })}
            </div>
          </section>

          <TeamStats members={members} norms={norms} />
        </>
      )}
    </div>
  );
}
