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

  const normsError = normsQuery.isError
    ? normsQuery.error instanceof Error
      ? normsQuery.error
      : new Error("Die Normen konnten nicht geladen werden.")
    : null;

  return (
    <div className="space-y-[var(--space-5)]">
      <header className="space-y-[var(--space-2)]">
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
            <div className="grid grid-cols-1 gap-[var(--space-3)] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                          "relative flex flex-1 flex-col gap-[var(--space-1)] p-[var(--space-2)] pl-[var(--space-3)] before:absolute before:inset-y-0 before:left-0 before:w-[var(--stripe)] before:content-['']",
                          member.isFun ? "before:bg-blue" : "before:bg-orange",
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-[var(--space-1)]">
                          <span className="font-mono text-xs font-bold uppercase tracking-[0.06em] text-accent">
                            {member.personnelNumber}
                          </span>
                          <Badge variant={statusBadgeVariant(member.status)}>
                            {member.status}
                          </Badge>
                        </div>

                        <div className="space-y-[var(--space-1)]">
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

                        <div className="mt-auto flex flex-wrap items-center justify-between gap-[var(--space-1)] border-t border-line-soft pt-[var(--space-2)] font-mono text-xs font-bold text-fg-dim">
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

          <TeamStats
            members={members}
            norms={norms}
            normsError={normsError}
            onRetryNorms={() => void normsQuery.refetch()}
          />

          <section
            aria-labelledby="team-gruppenbild-titel"
            className="space-y-[var(--space-2)]"
          >
            <h2
              id="team-gruppenbild-titel"
              className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent"
            >
              Belegschaftsfoto
            </h2>
            <figure className="m-0 border-[length:var(--border)] border-strong bg-surface fx-shadow-hard">
              <img
                src="/team/gruppe-hq.webp"
                srcSet="/team/gruppe-hq-1200.webp 1200w, /team/gruppe-hq.webp 2400w"
                sizes="(min-width: 1280px) 1200px, 100vw"
                width={2400}
                height={1340}
                loading="lazy"
                decoding="async"
                alt="Vier Teammitglieder in orangefarbenen und dunklen Arbeitsanzügen mit Helmen stehen nachts im Regen vor dem leuchtenden IBSO-Hauptquartier. Links neben der Mitte steht der Schneemann Rudolf mit Weihnachtsmütze und Schal, eine Person hält eine Zuckerstange."
                className="block h-auto w-full"
              />
              <figcaption className="border-t border-line-soft p-[var(--space-2)] font-mono text-xs font-bold text-fg-dim">
                Belegschaftsfoto vor der Hauptverwaltung, Wintersaison.
                Schneemann: Rudolf, Mitarbeiter ehrenhalber.
              </figcaption>
            </figure>
          </section>
        </>
      )}
    </div>
  );
}
