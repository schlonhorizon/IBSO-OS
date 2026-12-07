import { ArrowLeft, BookOpen, Pencil } from "lucide-react";
import { useId, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
    <div
      className={
        className ? `bg-surface px-4 py-3 ${className}` : "bg-surface px-4 py-3"
      }
    >
      <dt className="flex items-center justify-between gap-2 text-[10px] font-extrabold font-wide uppercase tracking-[0.12em] text-fg-faint">
        <span>{label}</span>
        {note && <span className="font-mono font-semibold">{note}</span>}
      </dt>
      <dd
        className={
          mono
            ? "mt-1 wrap-anywhere font-mono font-bold text-fg"
            : multiline
              ? "mt-1 wrap-anywhere whitespace-pre-wrap font-semibold text-fg"
              : "mt-1 wrap-anywhere font-semibold text-fg"
        }
      >
        {value ? value : <span className="text-fg-faint">–</span>}
      </dd>
    </div>
  );
}

export function ProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const switcherId = useId();
  const [editOpen, setEditOpen] = useState(false);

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

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/team"
            className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim hover:text-accent"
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

        <div className="flex items-center gap-3">
          <label
            htmlFor={switcherId}
            className="text-[11px] font-extrabold font-wide uppercase tracking-[0.1em] text-fg-dim"
          >
            Mitarbeiter
          </label>
          <div className="min-w-56">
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
        className="grid grid-cols-1 items-start gap-8 md:grid-cols-[320px_minmax(0,1fr)]"
      >
        <div className="space-y-4">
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-[length:var(--border)] border-line bg-surface px-4 py-3">
            <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-accent">
              {member.personnelNumber}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {member.isFun && <Badge variant="valid">Spaßmitarbeiter</Badge>}
              <Badge variant={statusBadgeVariant(member.status)}>
                {member.status}
              </Badge>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="space-y-2">
            <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
              {member.name}
            </h1>
            <p className="font-mono text-sm font-bold uppercase tracking-[0.06em] text-accent">
              {roleSubtitle}
            </p>
          </div>

          {member.motto && (
            <blockquote className="border-l-[length:var(--border)] border-orange pl-4 text-xl font-extrabold font-wide leading-snug text-fg">
              „{member.motto}“
            </blockquote>
          )}

          <div className="grid grid-cols-2 gap-[var(--border)] border-[length:var(--border)] border-line bg-line sm:grid-cols-4">
            <div className="bg-surface p-4">
              <div className="font-sans text-3xl font-black font-wider leading-none text-fg tabular-nums">
                {memberNorms.length}
              </div>
              <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
                Normen
              </div>
            </div>

            <div className="bg-surface p-4">
              <div className="font-mono text-2xl font-bold leading-none text-fg">
                {favoriteSeries ? `IBSO ${favoriteSeries}` : "–"}
              </div>
              <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
                Lieblingsreihe
              </div>
            </div>

            <div className="bg-surface p-4">
              <div className="font-mono text-2xl font-bold leading-none text-fg tabular-nums">
                Stufe {member.clearanceLevel}/5
              </div>
              <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
                Freigabe
              </div>
            </div>

            <div className="bg-surface p-4">
              <div className="wrap-anywhere text-sm font-extrabold font-wide uppercase leading-tight text-fg">
                {member.status}
              </div>
              <div className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-fg-dim">
                Status
              </div>
            </div>
          </div>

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

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={() => setEditOpen(true)}>
              <Pencil
                className="h-4 w-4"
                strokeWidth={2.5}
                aria-hidden="true"
              />
              Akte bearbeiten
            </Button>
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

      <section aria-label={`Normen von ${member.name}`} className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b-[length:var(--border)] border-line pb-3">
          <h2 className="wrap-anywhere text-2xl font-black font-wider uppercase leading-tight text-fg">
            Normen von {member.name}
          </h2>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
            {memberNorms.length}{" "}
            {memberNorms.length === 1 ? "Eintrag" : "Einträge"}
          </span>
        </div>

        {memberNorms.length > 0 ? (
          <div className="divide-y divide-line-soft border-[length:var(--border)] border-line bg-surface">
            {memberNorms.map((norm) => (
              <Link
                key={norm.id}
                to={`/norm/${norm.id}`}
                className="grid grid-cols-1 items-center gap-2 border-l-[length:var(--stripe)] border-l-transparent px-4 py-3 text-fg no-underline fx-transition-fast hover:border-l-neon hover:bg-hover hover:no-underline md:grid-cols-[150px_minmax(0,1fr)_220px]"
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
                : "Für diese Person liegen über die Normen-API derzeit noch keine Normen vor."
            }
          />
        )}
      </section>

      <EditProfileDialog
        member={member}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </div>
  );
}
