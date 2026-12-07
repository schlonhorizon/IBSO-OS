import { coinRules } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Award,
  Download,
  ExternalLink,
  Printer,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  StatGrid,
  StatItem,
  Textarea,
  useOptionalToast,
} from "../../ui";
import {
  type Account,
  adjust,
  coinKeys,
  equip,
  fetchAccount,
  type InventoryEntry,
  transfer,
  useCoinMutation,
} from "./api";
import { assetUrl } from "./shop";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

function nextTitleInfo(earned: number) {
  const next = coinRules.titles.find((entry) => entry.minimum > earned);
  if (!next) {
    return "Höchster Amtstitel der Münzstelle erreicht.";
  }
  const missing = next.minimum - earned;
  return `Noch ${missing} verdiente ${missing === 1 ? "Coin" : "Coins"} bis „${next.name}“.`;
}

function CoinForm({ slug, admin = false }: { slug: string; admin?: boolean }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const toast = useOptionalToast();
  const mutation = useCoinMutation(
    () =>
      admin
        ? adjust(slug, Number(amount), memo)
        : transfer(slug, Number(amount)),
    () => {
      setAmount("");
      setMemo("");
      toast?.toast({ title: "Buchung abgeschlossen", variant: "success" });
    },
  );

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field
        label={admin ? "Korrektur in Coins" : "Coins überweisen"}
        htmlFor={`${id}-amount`}
        required
        hint={
          admin
            ? "Positive Beträge gutschreiben, negative Beträge abziehen."
            : "Wird in einer Transaktion auf beiden Konten verbucht."
        }
      >
        <Input
          id={`${id}-amount`}
          type="number"
          step={1}
          mono
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          min={admin ? -coinRules.maxAdjustment : 1}
          max={admin ? coinRules.maxAdjustment : coinRules.maxTransfer}
        />
      </Field>
      {admin && (
        <Field label="Aktenvermerk" htmlFor={`${id}-memo`} required>
          <Textarea
            id={`${id}-memo`}
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            maxLength={160}
            placeholder="Begründung für den Kontoauszug …"
          />
        </Field>
      )}
      <Button
        type="submit"
        variant={admin ? "default" : "primary"}
        disabled={mutation.isPending}
      >
        {admin ? (
          <ShieldCheck
            className="h-4 w-4"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        ) : (
          <ArrowRightLeft
            className="h-4 w-4"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        )}
        {admin ? "Korrektur buchen" : "Coins schicken"}
      </Button>
      {mutation.error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {mutation.error.message}
        </p>
      )}
    </form>
  );
}

function InventoryRow({ entry, own }: { entry: InventoryEntry; own: boolean }) {
  const { item } = entry;
  const toggle = useCoinMutation(() => equip(entry.id));
  const asset = item.kind === "download" ? assetUrl(item.value) : null;
  const cosmetic = item.kind === "frame" || item.kind === "name-color";
  const expired =
    entry.expiresAt !== null && Date.parse(entry.expiresAt) <= Date.now();

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="min-w-0 wrap-anywhere font-bold text-fg">{item.name}</p>
        {entry.text && (
          <p className="min-w-0 wrap-anywhere font-mono text-xs text-fg-dim">
            „{entry.text}“
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {entry.active && <Badge variant="valid">Angelegt</Badge>}
        {item.kind === "confetti" && (
          <Badge variant={entry.usedAt ? "neutral" : "accent"}>
            {entry.usedAt ? "Verwendet" : "Für nächsten Login"}
          </Badge>
        )}
        {entry.expiresAt && (
          <Badge variant={expired ? "neutral" : "valid"}>
            {expired
              ? "Abgelaufen"
              : `Bis ${dateFormat.format(new Date(entry.expiresAt))}`}
          </Badge>
        )}
        {own && cosmetic && (
          <Button
            size="sm"
            variant="default"
            disabled={toggle.isPending}
            onClick={() => toggle.mutate()}
          >
            <Sparkles
              className="h-3.5 w-3.5"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            {entry.active ? "Ablegen" : "Anlegen"}
          </Button>
        )}
        {own && asset && (
          <>
            <Button size="sm" variant="default" asChild>
              <a href={asset} target="_blank" rel="noopener noreferrer">
                <ExternalLink
                  className="h-3.5 w-3.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Ansehen
              </a>
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <a href={asset} download>
                <Download
                  className="h-3.5 w-3.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Herunterladen
              </a>
            </Button>
          </>
        )}
        {own && item.kind === "print" && (
          <Button size="sm" variant="default" asChild>
            <Link
              to={`/shop/druck/${encodeURIComponent(item.id)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Printer
                className="h-3.5 w-3.5"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Druckseite öffnen
            </Link>
          </Button>
        )}
      </div>
      {toggle.error && (
        <p className="w-full text-sm text-danger" role="alert">
          {toggle.error.message}
        </p>
      )}
    </li>
  );
}

export function CoinAccount({ slug }: { slug: string }) {
  const account = useQuery({
    queryKey: coinKeys.account(slug),
    queryFn: () => fetchAccount(slug),
    retry: false,
  });
  const location = useLocation();

  const accountId = account.data?.id;
  useEffect(() => {
    if (location.hash === "#muenzkonto" && accountId !== undefined) {
      document.getElementById("muenzkonto")?.scrollIntoView();
    }
  }, [location.hash, accountId]);

  if (account.isPending) {
    return (
      <div id="muenzkonto" className="mt-8">
        <LoadingState label="Münzkonto wird geladen …" />
      </div>
    );
  }
  if (account.isError) {
    return (
      <div id="muenzkonto" className="mt-8">
        <ErrorState
          title="Münzkonto nicht erreichbar"
          message={account.error.message}
          onRetry={() => void account.refetch()}
        />
      </div>
    );
  }

  const data = account.data;
  return (
    <section
      id="muenzkonto"
      aria-label={`Münzkonto von ${data.name}`}
      className="mt-8 space-y-4"
    >
      <Panel accent="orange" className="p-4 sm:p-6">
        <PanelHeader>
          <PanelTitle>Münzkonto</PanelTitle>
          <Badge variant="accent">
            <Award
              className="mr-1 h-3.5 w-3.5"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            {data.title}
          </Badge>
        </PanelHeader>
        <StatGrid columns={2}>
          <StatItem
            label="Guthaben"
            value={`${data.balance} Coins`}
            variant="mono"
          />
          <StatItem
            label="Verdient"
            value={`${data.earned} Coins`}
            variant="mono"
          />
        </StatGrid>
        <p className="mt-3 font-mono text-xs text-fg-dim">
          {nextTitleInfo(data.earned)}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="default" asChild>
            <Link to="/shop">
              <ShoppingBag
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              IBSO-Shop
            </Link>
          </Button>
          <Button variant="default" asChild>
            <Link to="/muenztafel">
              <Trophy
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Rangliste
            </Link>
          </Button>
        </div>
      </Panel>

      {(!data.isOwn || data.canAdjust) && (
        <Panel className="p-4 sm:p-6">
          <PanelHeader>
            <PanelTitle>Buchung veranlassen</PanelTitle>
          </PanelHeader>
          <div className="grid gap-6 md:grid-cols-2">
            {!data.isOwn && <CoinForm key={slug} slug={slug} />}
            {data.canAdjust && (
              <CoinForm key={`admin-${slug}`} slug={slug} admin />
            )}
          </div>
        </Panel>
      )}

      {data.statement && (
        <Panel className="p-4 sm:p-6">
          <PanelHeader>
            <PanelTitle>Kontoauszug</PanelTitle>
            <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
              {data.statement.length}{" "}
              {data.statement.length === 1 ? "Buchung" : "Buchungen"}
            </span>
          </PanelHeader>
          <Statement entries={data.statement} />
        </Panel>
      )}

      <Panel className="p-4 sm:p-6">
        <PanelHeader>
          <PanelTitle>Inventar</PanelTitle>
          <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
            {data.inventory.length}{" "}
            {data.inventory.length === 1 ? "Artikel" : "Artikel"}
          </span>
        </PanelHeader>
        {data.inventory.length ? (
          <ul className="divide-y divide-line-soft">
            {data.inventory.map((entry) => (
              <InventoryRow key={entry.id} entry={entry} own={data.isOwn} />
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Inventar leer"
            description="Im IBSO-Shop warten Rahmen, Namensfarben, Druckvorlagen und Grafiken."
            action={
              data.isOwn ? (
                <Button variant="primary" asChild>
                  <Link to="/shop">Zum IBSO-Shop</Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </Panel>
    </section>
  );
}

function Statement({
  entries,
}: {
  entries: NonNullable<Account["statement"]>;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!entries.length) {
    return (
      <EmptyState
        title="Keine Buchungen"
        description="Normen anlegen, Tafeln eingeschaltet lassen oder im Feed aktiv sein bringt erste Coins."
      />
    );
  }
  return (
    <>
      <ol className="divide-y divide-line-soft">
        {(expanded ? entries : entries.slice(0, 10)).map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
          >
            <span className="min-w-0 flex-1 wrap-anywhere font-medium text-fg">
              {row.memo}
            </span>
            <time
              className="font-mono text-xs text-fg-dim"
              dateTime={row.createdAt}
            >
              {dateFormat.format(new Date(row.createdAt))}
            </time>
            <span
              className={
                row.amount >= 0
                  ? "font-mono font-bold text-success"
                  : "font-mono font-bold text-danger"
              }
            >
              {row.amount > 0 ? "+" : ""}
              {row.amount} Coins
            </span>
          </li>
        ))}
      </ol>
      {entries.length > 10 && (
        <Button
          className="mt-3"
          variant="ghost"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? "Weniger anzeigen"
            : `Alle ${entries.length} Buchungen anzeigen`}
        </Button>
      )}
    </>
  );
}
