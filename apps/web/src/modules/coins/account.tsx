import { coinRules } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Badge, Button, EmptyState, ErrorState, Field, Input, LoadingState,
  Panel, PanelHeader, PanelTitle, StatGrid, StatItem, Textarea, useOptionalToast,
} from "../../ui";
import { type Account, adjust, coinKeys, equip, fetchAccount, type InventoryEntry, transfer, useCoinMutation } from "./api";
import { assetUrl } from "./shop";

const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });

function CoinForm({ slug, admin = false }: { slug: string; admin?: boolean }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const toast = useOptionalToast();
  const mutation = useCoinMutation(() => admin ? adjust(slug, Number(amount), memo) : transfer(slug, Number(amount)), () => {
    setAmount("");
    setMemo("");
    toast?.toast({ title: "Buchung abgeschlossen", variant: "success" });
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <Field label={admin ? "Korrektur in Coins" : "Coins überweisen"} htmlFor={`${id}-amount`} required hint={admin ? "Negative Beträge werden abgezogen." : undefined}>
        <Input id={`${id}-amount`} type="number" step={1} value={amount} onChange={(event) => setAmount(event.target.value)}
          min={admin ? -coinRules.maxAdjustment : 1} max={admin ? coinRules.maxAdjustment : coinRules.maxTransfer} />
      </Field>
      {admin && (
        <Field label="Aktenvermerk" htmlFor={`${id}-memo`} required>
          <Textarea id={`${id}-memo`} value={memo} onChange={(event) => setMemo(event.target.value)} maxLength={160} />
        </Field>
      )}
      <Button type="submit" variant={admin ? "secondary" : "primary"} disabled={mutation.isPending}>
        {admin ? "Korrektur buchen" : "Coins schicken"}
      </Button>
      {mutation.error && <p role="alert" className="text-sm text-danger">{mutation.error.message}</p>}
    </form>
  );
}

function InventoryRow({ entry, own }: { entry: InventoryEntry; own: boolean }) {
  const { item } = entry;
  const toggle = useCoinMutation(() => equip(entry.id));
  const asset = item.kind === "download" ? assetUrl(item.value) : null;
  const cosmetic = item.kind === "frame" || item.kind === "name-color";
  const expired = entry.expiresAt !== null && Date.parse(entry.expiresAt) <= Date.now();

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <span className="min-w-0 wrap-anywhere font-bold">{item.name}</span>
      <div className="flex flex-wrap items-center gap-2">
        {entry.active && <Badge variant="valid">Angelegt</Badge>}
        {item.kind === "confetti" && <Badge variant="muted">{entry.usedAt ? "Verwendet" : "Für nächsten Login"}</Badge>}
        {entry.expiresAt && <Badge variant={expired ? "muted" : "valid"}>{expired ? "Abgelaufen" : `Bis ${dateFormat.format(new Date(entry.expiresAt))}`}</Badge>}
        {own && cosmetic && (
          <Button size="sm" variant="secondary" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
            {entry.active ? "Ablegen" : "Anlegen"}
          </Button>
        )}
        {own && asset && <Button size="sm" variant="secondary" asChild><a href={asset} download>Herunterladen</a></Button>}
        {own && item.kind === "print" && (
          <Button size="sm" variant="secondary" asChild>
            <Link to={`/shop/druck/${item.id}`} target="_blank" rel="noopener">Druckseite öffnen</Link>
          </Button>
        )}
      </div>
      {toggle.error && <p className="w-full text-sm text-danger" role="alert">{toggle.error.message}</p>}
    </li>
  );
}

export function CoinAccount({ slug }: { slug: string }) {
  const account = useQuery({ queryKey: coinKeys.account(slug), queryFn: () => fetchAccount(slug), retry: false });
  const location = useLocation();

  useEffect(() => {
    if (location.hash === "#muenzkonto" && account.data) {
      document.getElementById("muenzkonto")?.scrollIntoView();
    }
  }, [location.hash, account.data?.id]);

  if (account.isPending) return <LoadingState label="Münzkonto wird geladen …" />;
  if (account.isError) return <ErrorState title="Münzkonto nicht erreichbar" message={account.error.message} onRetry={() => void account.refetch()} />;

  const data = account.data;
  return (
    <div id="muenzkonto" className="mt-8 space-y-4">
      <Panel accent="orange" className="p-4 sm:p-6">
        <PanelHeader>
          <PanelTitle>Münzkonto</PanelTitle>
          <Badge variant="accent">{data.title}</Badge>
        </PanelHeader>
        <StatGrid columns={2}>
          <StatItem label="Guthaben" value={`${data.balance} Coins`} />
          <StatItem label="Verdient" value={`${data.earned} Coins`} />
        </StatGrid>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" asChild><Link to="/shop">IBSO-Shop</Link></Button>
          <Button variant="secondary" asChild><Link to="/muenztafel">Rangliste</Link></Button>
        </div>
      </Panel>
      {(!data.isOwn || data.canAdjust) && (
        <Panel className="p-4 sm:p-6">
          <PanelHeader><PanelTitle>Buchung veranlassen</PanelTitle></PanelHeader>
          <div className="grid gap-6 md:grid-cols-2">
            {!data.isOwn && <CoinForm key={slug} slug={slug} />}
            {data.canAdjust && <CoinForm key={`admin-${slug}`} slug={slug} admin />}
          </div>
        </Panel>
      )}
      {data.statement && (
        <Panel className="p-4 sm:p-6">
          <PanelHeader><PanelTitle>Kontoauszug</PanelTitle></PanelHeader>
          <Statement entries={data.statement} />
        </Panel>
      )}
      <Panel className="p-4 sm:p-6">
        <PanelHeader><PanelTitle>Inventar</PanelTitle></PanelHeader>
        {data.inventory.length ? (
          <ul className="divide-y divide-line-soft">
            {data.inventory.map((entry) => <InventoryRow key={entry.id} entry={entry} own={data.isOwn} />)}
          </ul>
        ) : <EmptyState title="Inventar leer" />}
      </Panel>
    </div>
  );
}

function Statement({ entries }: { entries: NonNullable<Account["statement"]> }) {
  const [expanded, setExpanded] = useState(false);
  if (!entries.length) return <EmptyState title="Keine Buchungen" />;
  return (
    <>
      <ol className="divide-y divide-line-soft">
        {(expanded ? entries : entries.slice(0, 10)).map((row) => (
          <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <span className="min-w-0 wrap-anywhere">{row.memo}</span>
            <time className="font-mono text-xs text-fg-dim" dateTime={row.createdAt}>{dateFormat.format(new Date(row.createdAt))}</time>
            <span className="font-mono font-bold">{row.amount > 0 ? "+" : ""}{row.amount} Coins</span>
          </li>
        ))}
      </ol>
      {entries.length > 10 && (
        <Button className="mt-3" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Weniger anzeigen" : `Alle ${entries.length} Buchungen anzeigen`}
        </Button>
      )}
    </>
  );
}
