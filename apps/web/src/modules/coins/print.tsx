import {
  type PersonalField,
  type PersonalValues,
  type SessionProfile,
  sanitizePersonalText,
} from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Link, useParams } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { Badge, Button, ErrorState, LoadingState } from "../../ui";
import {
  type Account,
  coinKeys,
  fetchAccount,
  fetchNormCount,
  fetchProfileDossier,
} from "./api";

const dateOnly = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" });

export function resolvePersonalText(
  personalization: PersonalValues | null | undefined,
  fields: readonly PersonalField[] | null | undefined,
  key: string,
  fallback: string,
): string {
  const field = fields?.find((entry) => entry.key === key);
  const raw = personalization?.[key];
  const limit = field?.maxLength;
  if (typeof raw === "string") {
    const cleaned = sanitizePersonalText(raw, limit);
    if (cleaned) return cleaned;
  }
  if (typeof field?.defaultValue === "string" && field.defaultValue) {
    return field.defaultValue;
  }
  return fallback;
}

export function SickNoteSheet({
  name,
  personnelNumber,
  today,
  reason = "Bin 24/7 am Kotzen.",
}: {
  name: string;
  personnelNumber: string;
  today: string;
  reason?: string;
}) {
  return (
    <article className="coin-print-sheet space-y-6 p-6 sm:p-10">
      <div className="coin-print-hazard" aria-hidden="true" />
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-[length:var(--border)] border-line pb-4">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-accent">
            IBSO · Personalabteilung · Formblatt K-01
          </p>
          <h1 className="mt-1 text-2xl font-black font-wider uppercase sm:text-4xl">
            Krankmeldung
          </h1>
        </div>
        <Badge variant="accent">Eilsache · Dienstbefreiung</Badge>
      </header>

      <div className="border-[length:var(--border)] border-orange bg-bg p-5">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Amtliche Begründung
        </p>
        <p className="mt-2 wrap-anywhere text-2xl font-black font-wide uppercase leading-tight sm:text-3xl">
          „{reason}“
        </p>
      </div>

      <dl className="grid gap-4 border-[length:var(--border-mid)] border-line p-4 sm:grid-cols-2">
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Antragsteller
          </dt>
          <dd className="mt-1 font-bold">{name}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Personalnummer
          </dt>
          <dd className="mt-1 font-mono font-bold">{personnelNumber}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Ausstellungsdatum
          </dt>
          <dd className="mt-1 font-mono">{today}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Maßnahme
          </dt>
          <dd className="mt-1">
            Sofortige Freistellung vom Schicht- und Normendienst
          </dd>
        </div>
      </dl>

      <p className="text-sm text-fg-dim">
        Hiermit wird bestätigt, dass die oben genannte Fachkraft aus dem
        angegebenen Grund unverzüglich vom regulären Normendienst freizustellen
        ist. Bis zur Wiederherstellung der Dienstfähigkeit ist ein
        Sicherheitsabstand zum Mainframe einzuhalten.
      </p>

      <footer className="grid gap-6 border-t-[length:var(--border-mid)] border-line pt-6 sm:grid-cols-2">
        <div>
          <p className="font-mono text-xs uppercase text-fg-faint">
            Datum / Unterschrift Antragsteller
          </p>
          <div className="mt-8 border-b border-line" />
        </div>
        <div>
          <p className="font-mono text-xs uppercase text-fg-faint">
            Dienststempel · Prüfstelle FFM-01
          </p>
          <div className="mt-3 inline-block border-[length:var(--border)] border-orange px-3 py-1 font-mono text-xs font-bold uppercase text-accent">
            GENEHMIGT · IBSO-OS
          </div>
        </div>
      </footer>
    </article>
  );
}

export function ParkingPermitSheet({
  name,
  title,
  personnelNumber,
  clearance,
  today,
  vehicle = "Werks-LKW · Schlepper · Explorermobil",
}: {
  name: string;
  title: string;
  personnelNumber: string;
  clearance: string;
  today: string;
  vehicle?: string;
}) {
  return (
    <article className="coin-print-sheet space-y-6 p-6 sm:p-10">
      <div className="coin-print-hazard" aria-hidden="true" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-16 w-16 items-center justify-center border-[length:var(--border)] border-strong bg-blue text-4xl font-black font-wider text-on-blue">
            P
          </span>
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-accent">
              IBSO · Sicherheitsbereich Mainframe FFM-01
            </p>
            <h1 className="text-2xl font-black font-wider uppercase sm:text-4xl">
              Mainframe-Parkausweis
            </h1>
          </div>
        </div>
        <Badge variant="valid">Sichtbar auslegen</Badge>
      </header>

      <dl className="grid gap-4 border-[length:var(--border)] border-line bg-bg p-5 sm:grid-cols-2">
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Inhaber
          </dt>
          <dd className="mt-1 text-xl font-black font-wide uppercase">
            {name}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Wohlstandsstufe
          </dt>
          <dd className="mt-1 font-bold">{title}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Personalnummer
          </dt>
          <dd className="mt-1 font-mono font-bold">{personnelNumber}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Freigabe
          </dt>
          <dd className="mt-1 font-mono font-bold">{clearance}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Zugelassene Fahrzeuge
          </dt>
          <dd className="mt-1 wrap-anywhere">{vehicle}</dd>
        </div>
        <div>
          <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
            Ausgestellt am
          </dt>
          <dd className="mt-1 font-mono">{today}</dd>
        </div>
      </dl>

      <p className="font-mono text-xs uppercase tracking-[0.06em] text-fg-dim">
        Berechtigt zum Abstellen auf Fundament-Stellplätzen unmittelbar neben
        dem IBSO-Mainframe. Nicht konforme Parkwinkel werden gebührenpflichtig
        umgenormt.
      </p>
      <div className="coin-print-hazard" aria-hidden="true" />
    </article>
  );
}

export function EmployeeCertificateSheet({
  account,
  personnelNumber,
  roleTitle,
  normCount,
  today,
  award = "Amtliche Auszeichnung der Intergalaktischen Münzstelle",
}: {
  account: Pick<
    Account,
    "name" | "title" | "nameColor" | "nameStyle" | "earned" | "balance"
  >;
  personnelNumber: string;
  roleTitle: string;
  normCount: number;
  today: string;
  award?: string;
}) {
  return (
    <article className="coin-print-sheet space-y-6 p-6 sm:p-10">
      <div className="coin-print-hazard" aria-hidden="true" />
      <header className="space-y-2 border-b-[length:var(--border)] border-orange pb-6 text-center">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-accent">
          Intergalaktische Baustandard Organisation · Ehrenurkunde
        </p>
        <h1 className="text-3xl font-black font-wider uppercase sm:text-5xl">
          Mitarbeiter des Monats
        </h1>
        <p className="wrap-anywhere font-mono text-xs uppercase tracking-[0.12em] text-fg-dim">
          {award}
        </p>
      </header>

      <div className="space-y-2 py-4 text-center">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-fg-faint">
          Hiermit wird feierlich ausgezeichnet
        </p>
        <p
          className="wrap-anywhere text-3xl font-black font-wider uppercase sm:text-5xl"
          data-coin-name-style={account.nameStyle ?? undefined}
          data-coin-name-color={
            account.nameStyle ? undefined : (account.nameColor ?? undefined)
          }
        >
          {account.name}
        </p>
        <p className="font-mono text-sm font-bold uppercase tracking-[0.08em] text-accent">
          {account.title}
        </p>
        {roleTitle && <p className="text-sm text-fg-dim">{roleTitle}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-4 border-[length:var(--border)] border-line bg-bg p-5 sm:grid-cols-4">
        <div>
          <dt className="font-mono text-[11px] font-bold uppercase text-fg-faint">
            Personalnummer
          </dt>
          <dd className="mt-1 font-mono text-lg font-bold">
            {personnelNumber}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] font-bold uppercase text-fg-faint">
            Normen angelegt
          </dt>
          <dd className="mt-1 font-mono text-lg font-bold">{normCount}</dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] font-bold uppercase text-fg-faint">
            Verdiente Coins
          </dt>
          <dd className="mt-1 font-mono text-lg font-bold">{account.earned}</dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] font-bold uppercase text-fg-faint">
            Kontostand
          </dt>
          <dd className="mt-1 font-mono text-lg font-bold">
            {account.balance}
          </dd>
        </div>
      </dl>

      <footer className="flex flex-wrap items-end justify-between gap-4 border-t-[length:var(--border-mid)] border-line pt-6">
        <div className="font-mono text-xs text-fg-dim">
          Ausgestellt am {today} · Sektor Massage-2(A-B)b
        </div>
        <div className="border-[length:var(--border)] border-orange px-4 py-2 font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          GEPRÜFT · IBSO-OS SIEGEL
        </div>
      </footer>
    </article>
  );
}

export function PrintDocumentPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const profile =
    useQueryClient().getQueryData<SessionProfile>(sessionQueryKey);

  const accountQuery = useQuery({
    queryKey: coinKeys.account(profile?.slug ?? ""),
    queryFn: () => fetchAccount(profile?.slug ?? ""),
    enabled: Boolean(profile?.slug),
    retry: false,
  });

  const dossierQuery = useQuery({
    queryKey: ["coins", "dossier", profile?.slug ?? ""],
    queryFn: () => fetchProfileDossier(profile?.slug ?? ""),
    enabled: Boolean(profile?.slug),
    retry: false,
  });

  const normCountQuery = useQuery({
    queryKey: ["coins", "norm-count", profile?.id ?? 0],
    queryFn: () => {
      if (!profile) return Promise.resolve(0);
      return fetchNormCount(profile);
    },
    enabled: Boolean(profile),
    retry: false,
  });

  if (!profile || accountQuery.isPending) {
    return <LoadingState label="Druckvorlage wird vorbereitet …" />;
  }

  if (accountQuery.isError) {
    return (
      <ErrorState
        title="Druckvorlage nicht erreichbar"
        message={accountQuery.error.message}
        onRetry={() => void accountQuery.refetch()}
      />
    );
  }

  const account = accountQuery.data;
  const entry = account.inventory.find(
    (inv) => inv.item.id === itemId && inv.item.kind === "print",
  );

  if (!entry) {
    return (
      <ErrorState
        title="Druckvorlage nicht freigeschaltet"
        message="Diese Druckvorlage befindet sich nicht in deinem Inventar. Du kannst sie im IBSO-Shop erwerben."
        action={
          <Button variant="primary" asChild>
            <Link to="/shop">Zum IBSO-Shop</Link>
          </Button>
        }
      />
    );
  }

  const dossier = dossierQuery.data;
  const personnelNumber =
    dossier?.personnelNumber ?? `IBSO-${String(profile.id).padStart(4, "0")}`;
  const clearance = dossier
    ? `Stufe ${dossier.clearanceLevel} von 5`
    : "Stufe 1 von 5";
  const roleTitle = dossier?.title ?? "";
  const normCount = normCountQuery.data ?? 0;
  const today = dateOnly.format(new Date());

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="coin-print-controls flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" asChild>
          <Link to={`/profil/${profile.slug}#muenzkonto`}>
            <ArrowLeft
              className="h-4 w-4"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            Zurück zum Inventar
          </Link>
        </Button>
        <Button variant="primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          Dokument drucken
        </Button>
      </div>

      {entry.item.value === "sick-note" ? (
        <SickNoteSheet
          name={account.name}
          personnelNumber={personnelNumber}
          today={today}
          reason={resolvePersonalText(
            entry.personalization,
            entry.item.personal,
            "reason",
            "Bin 24/7 am Kotzen.",
          )}
        />
      ) : entry.item.value === "parking-permit" ? (
        <ParkingPermitSheet
          name={account.name}
          title={account.title}
          personnelNumber={personnelNumber}
          clearance={clearance}
          today={today}
          vehicle={resolvePersonalText(
            entry.personalization,
            entry.item.personal,
            "vehicle",
            "Werks-LKW · Schlepper · Explorermobil",
          )}
        />
      ) : entry.item.value === "employee" ? (
        <EmployeeCertificateSheet
          account={account}
          personnelNumber={personnelNumber}
          roleTitle={roleTitle}
          normCount={normCount}
          today={today}
          award={resolvePersonalText(
            entry.personalization,
            entry.item.personal,
            "award",
            "Amtliche Auszeichnung der Intergalaktischen Münzstelle",
          )}
        />
      ) : (
        <article className="coin-print-sheet space-y-4 p-6 sm:p-10">
          <div className="coin-print-hazard" aria-hidden="true" />
          <h1 className="text-3xl font-black font-wider uppercase">
            {entry.item.name}
          </h1>
          <p className="text-fg-dim">{entry.item.description}</p>
          <p className="font-mono text-sm">
            Ausgestellt für {account.name} ({account.title}) am {today}.
          </p>
          {entry.item.personal && entry.personalization && (
            <dl className="grid gap-3 border-[length:var(--border-mid)] border-line p-4">
              {entry.item.personal
                .filter((field) => field.type === "text")
                .map((field) => (
                  <div key={field.key}>
                    <dt className="font-mono text-xs font-bold uppercase text-fg-faint">
                      {field.label}
                    </dt>
                    <dd className="mt-1 wrap-anywhere font-bold">
                      {resolvePersonalText(
                        entry.personalization,
                        entry.item.personal,
                        field.key,
                        String(field.defaultValue),
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
        </article>
      )}
    </div>
  );
}
