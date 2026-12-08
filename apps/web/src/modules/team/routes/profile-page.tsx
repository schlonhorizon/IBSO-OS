import { ArrowLeft, BookOpen, Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import {
  type ProfileTabContribution,
  useProfileTabs,
} from "../../../core/profile-tabs";
import {
  Badge,
  Button,
  cn,
  EmptyState,
  ErrorState,
  LoadingState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  StatItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../../ui";
import {
  normsForMember,
  statusBadgeVariant,
  useTeamMember,
  useTeamMembers,
  useTeamNorms,
} from "../api";
import { EditProfileDialog } from "../components/edit-profile-dialog";

interface DossierFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  multiline?: boolean;
  note?: string;
}

function DossierField({
  label,
  value,
  mono = false,
  multiline = false,
  note,
  className,
}: DossierFieldProps & { className?: string }) {
  return (
    <div className={cn("bg-surface p-[var(--space-2)]", className)}>
      <dt className="flex items-center justify-between gap-[var(--space-1)] text-[10px] font-extrabold font-wide uppercase tracking-[0.12em] text-fg-faint">
        <span>{label}</span>
        {note && <span className="font-mono font-semibold">{note}</span>}
      </dt>
      <dd
        className={cn(
          "mt-[var(--space-1)] wrap-anywhere text-fg",
          mono ? "font-mono font-bold" : "font-semibold",
          multiline && "whitespace-pre-wrap",
        )}
      >
        {value ? value : <span className="text-fg-faint">–</span>}
      </dd>
    </div>
  );
}

export function ProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const switcherId = useId();
  const [editOpen, setEditOpen] = useState(false);
  const pendingHashRef = useRef<string | null>(null);
  const registeredTabs = useProfileTabs();

  useEffect(() => {
    pendingHashRef.current = null;
  });

  const memberQuery = useTeamMember(slug);
  const membersQuery = useTeamMembers();
  const normsQuery = useTeamNorms();

  if (memberQuery.isPending) {
    return <LoadingState label="Mitarbeiterakte wird geladen …" />;
  }

  if (memberQuery.isError || !memberQuery.data) {
    return (
      <ErrorState
        title="Profil nicht gefunden"
        message={
          memberQuery.error instanceof Error
            ? memberQuery.error.message
            : "Die angeforderte Mitarbeiterakte existiert nicht."
        }
        action={
          <Button variant="primary" asChild>
            <Link to="/team">Zum Team</Link>
          </Button>
        }
      />
    );
  }

  const member = memberQuery.data;
  const allMembers = membersQuery.data ?? [member];
  const norms = normsQuery.data ?? [];
  const memberNorms = normsForMember(norms, member);
  const normsError = normsQuery.isError
    ? normsQuery.error instanceof Error
      ? normsQuery.error
      : new Error("Die Normen konnten nicht geladen werden.")
    : null;

  const seriesCounts = new Map<number, number>();
  for (const norm of memberNorms) {
    seriesCounts.set(
      norm.seriesCode,
      (seriesCounts.get(norm.seriesCode) ?? 0) + 1,
    );
  }
  const favoriteSeries = [...seriesCounts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0] - b[0],
  )[0]?.[0];

  const roleSubtitle =
    member.title || (member.isFun ? "Spaßmitarbeiter" : "Mitarbeiter der IBSO");

  const normenTab: ProfileTabContribution = {
    id: "normen",
    label: "Normen",
    order: 10,
    render: () => (
      <section
        id="normen"
        aria-label={`Normen von ${member.name}`}
        className="space-y-[var(--space-2)]"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-2)] border-b-[length:var(--border)] border-line pb-[var(--space-2)]">
          <h2 className="wrap-anywhere text-2xl font-black font-wider uppercase leading-tight text-fg">
            Normen von {member.name}
          </h2>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
            {normsError
              ? "Normenabruf gestört"
              : `${memberNorms.length} ${memberNorms.length === 1 ? "Eintrag" : "Einträge"}`}
          </span>
        </div>

        {normsError ? (
          <ErrorState
            title="Normen nicht erreichbar"
            message={normsError.message}
            onRetry={() => void normsQuery.refetch()}
          />
        ) : memberNorms.length > 0 ? (
          <div className="divide-y divide-line-soft border-[length:var(--border)] border-line bg-surface">
            {memberNorms.map((norm) => (
              <Link
                key={norm.id}
                to={`/norm/${norm.id}`}
                className="grid grid-cols-1 items-center gap-[var(--space-1)] border-l-[length:var(--stripe)] border-l-transparent p-[var(--space-2)] text-fg no-underline fx-transition-fast hover:border-l-neon hover:bg-hover hover:no-underline md:grid-cols-[150px_minmax(0,1fr)_220px]"
              >
                <span className="font-mono font-bold text-accent">
                  {norm.ibsoId}
                </span>
                <span className="min-w-0 wrap-anywhere font-bold">
                  {norm.title}
                </span>
                <span className="truncate font-mono text-xs text-fg-dim">
                  {norm.blueprintName || "–"}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Noch keine Normen"
            description={
              member.isFun
                ? "Rudolf denkt noch nach. Das kann dauern."
                : "Für diese Person sind bisher noch keine Normen eingetragen."
            }
            action={
              member.isFun ? undefined : (
                <div className="flex flex-wrap justify-center gap-[var(--space-2)]">
                  <Button variant="primary" asChild>
                    <Link to="/neu">Erste Norm anlegen</Link>
                  </Button>
                  <Button variant="ghost" asChild>
                    <Link to="/verzeichnis">Im Verzeichnis</Link>
                  </Button>
                </div>
              )
            }
          />
        )}
      </section>
    ),
  };

  const allTabs = [
    normenTab,
    ...registeredTabs.filter((tab) => tab.id !== "normen"),
  ].sort((a, b) => a.order - b.order);

  const rawHash = location.hash.replace(/^#/, "");
  let requestedTabId = rawHash;
  try {
    requestedTabId = rawHash ? decodeURIComponent(rawHash) : "";
  } catch {
    /* roh belassen */
  }

  const activeTab =
    allTabs.find((tab) => tab.id === requestedTabId) ?? allTabs[0];
  const activeTabId = activeTab?.id ?? "normen";

  function handleTabChange(nextTabId: string) {
    if (nextTabId === activeTabId) return;
    const targetHash = `#${nextTabId}`;
    if (
      location.hash === targetHash ||
      pendingHashRef.current === targetHash ||
      (typeof window !== "undefined" && window.location.hash === targetHash)
    ) {
      return;
    }
    pendingHashRef.current = targetHash;
    navigate({
      pathname: location.pathname,
      search: location.search,
      hash: targetHash,
    });
  }

  return (
    <div className="space-y-[var(--space-5)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
        <div className="space-y-[var(--space-1)]">
          <Link
            to="/team"
            className="inline-flex items-center gap-[var(--space-1)] font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim hover:text-accent"
          >
            <ArrowLeft
              className="h-3.5 w-3.5"
              strokeWidth={2.5}
              aria-hidden="true"
            />
            <span>Alle Mitarbeiter</span>
          </Link>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
            Mitarbeiterakte
            {member.isFun ? " · Spaßmitarbeiter" : ""}
            {member.isAdmin ? " · Administration" : ""}
          </p>
        </div>

        <div className="flex w-full min-w-0 flex-col gap-[var(--space-1)] sm:w-auto sm:flex-row sm:items-center sm:gap-[var(--space-2)]">
          <label
            htmlFor={switcherId}
            className="shrink-0 text-[11px] font-extrabold font-wide uppercase tracking-[0.1em] text-fg-dim"
          >
            Mitarbeiter
          </label>
          <div className="w-full min-w-0 sm:w-64">
            <Select
              value={member.slug}
              onValueChange={(nextSlug) => {
                if (nextSlug !== member.slug) {
                  navigate(`/profil/${nextSlug}`);
                }
              }}
            >
              <SelectTrigger id={switcherId} aria-label="Mitarbeiter wechseln">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {allMembers.map((entry) => (
                  <SelectItem key={entry.slug} value={entry.slug}>
                    {entry.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <section
        aria-label={`Akte von ${member.name}`}
        className="grid grid-cols-1 items-start gap-[var(--space-4)] md:grid-cols-[320px_minmax(0,1fr)]"
      >
        <div className="space-y-[var(--space-2)]">
          <div
            className={
              member.isFun
                ? "aspect-square w-full overflow-hidden border-[length:var(--border-mid)] border-blue bg-surface-2"
                : "aspect-square w-full overflow-hidden border-[length:var(--border-mid)] border-neon bg-surface-2 fx-glow"
            }
          >
            <img
              src={member.photo}
              alt={member.name}
              width={600}
              height={600}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-[var(--space-1)] border-[length:var(--border)] border-line bg-surface p-[var(--space-2)]">
            <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-accent">
              {member.personnelNumber}
            </span>
            <div className="flex flex-wrap items-center gap-[var(--space-1)]">
              {member.isFun && <Badge variant="valid">Spaßmitarbeiter</Badge>}
              <Badge variant={statusBadgeVariant(member.status)}>
                {member.status}
              </Badge>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-[var(--space-3)]">
          <div className="space-y-[var(--space-1)]">
            <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
              {member.name}
            </h1>
            <p className="font-mono text-sm font-bold uppercase tracking-[0.06em] text-accent">
              {roleSubtitle}
            </p>
          </div>

          {member.motto && (
            <blockquote className="border-l-[length:var(--border)] border-orange pl-[var(--space-2)] text-xl font-extrabold font-wide leading-snug text-fg">
              „{member.motto}“
            </blockquote>
          )}

          <StatGrid columns={4}>
            <StatItem
              label="Normen"
              value={normsError ? "–" : memberNorms.length}
            />
            <StatItem
              label="Lieblingsreihe"
              value={
                normsError || !favoriteSeries ? "–" : `IBSO ${favoriteSeries}`
              }
              variant="mono"
            />
            <StatItem
              label="Freigabe"
              value={`Stufe ${member.clearanceLevel}/5`}
              variant="mono"
            />
            <StatItem label="Status" value={member.status} variant="label" />
          </StatGrid>

          <dl className="grid grid-cols-1 gap-px border-[length:var(--border)] border-line bg-line-soft sm:grid-cols-2">
            <DossierField
              label="Personalnummer"
              value={member.personnelNumber}
              mono
              note="automatisch"
            />
            <DossierField label="Funktion" value={member.title} />
            <DossierField label="Spezialgebiet" value={member.specialty} />
            <DossierField label="Gehaltsstufe" value={member.payGrade} />
            <DossierField
              label="Sicherheitsfreigabe"
              value={`Stufe ${member.clearanceLevel} von 5`}
              mono
            />
            <DossierField
              label="Lieblingsbauteil"
              value={member.favoritePart}
            />
            <DossierField
              label="Lieblingsressource"
              value={member.favoriteResource}
            />
            <DossierField label="Status" value={member.status} />
            <DossierField
              label="Über mich"
              value={member.bio}
              multiline
              className="sm:col-span-2"
            />
          </dl>

          <div className="flex flex-wrap items-center gap-[var(--space-2)]">
            <EditProfileDialog
              member={member}
              open={editOpen}
              onOpenChange={setEditOpen}
              trigger={
                <Button variant="primary">
                  <Pencil
                    className="h-4 w-4"
                    strokeWidth={2.5}
                    aria-hidden="true"
                  />
                  Akte bearbeiten
                </Button>
              }
            />
            <Button variant="ghost" asChild>
              <Link
                to={`/verzeichnis?autor=${encodeURIComponent(member.name)}`}
              >
                <BookOpen
                  className="h-4 w-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Im Verzeichnis
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <Tabs value={activeTabId} onValueChange={handleTabChange}>
        <TabsList aria-label={`Bereiche von ${member.name}`}>
          {allTabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {allTabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id}>
            {tab.render({
              slug: member.slug,
              memberName: member.name,
              isFun: member.isFun,
            })}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
