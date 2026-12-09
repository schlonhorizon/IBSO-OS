import {
  coinRules,
  type LoginEffectId,
  loginEffectProducts,
  normalizeTafelDesign,
  normalizeTafelFormat,
} from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Award,
  Download,
  ExternalLink,
  Eye,
  Palette,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
  selectLoginEffect,
  setLoginEffectEnabled,
  transfer,
  useCoinMutation,
} from "./api";
import {
  downloadPersonalizedPng,
  PersonalizedGraphicSvg,
  resolveGraphicTemplate,
} from "./graphics";
import { resolvePersonalText } from "./print";
import { assetUrl } from "./shop";
import { TafelEditorDialog } from "./tafel-editor";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

function nextTitleInfo(earned: number) {
  const next = coinRules.titles.find((entry) => entry.minimum > earned);
  if (!next) {
    return "Höchste Wohlstandsstufe erreicht.";
  }
  return `Nächste Stufe: ${next.name} ab ${next.minimum} Coins`;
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

function InventoryRow({
  entry,
  own,
  buyerName,
  buyerTitle,
}: {
  entry: InventoryEntry;
  own: boolean;
  buyerName: string;
  buyerTitle: string;
}) {
  const { item } = entry;
  const toggle = useCoinMutation(() => equip(entry.id));
  const toast = useOptionalToast();
  const [downloading, setDownloading] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const template =
    item.kind === "download"
      ? resolveGraphicTemplate(item.id, item.value)
      : null;
  const isPersonalizedDownload = Boolean(
    item.kind === "download" && item.personal && template,
  );
  const asset = item.kind === "download" ? assetUrl(item.value) : null;
  const cosmetic =
    item.kind === "frame" ||
    item.kind === "name-color" ||
    item.kind === "name-style";
  const expired =
    entry.expiresAt !== null && Date.parse(entry.expiresAt) <= Date.now();
  const savedTextLines =
    item.personal
      ?.filter((field) => field.type === "text")
      .map((field) => ({
        key: field.key,
        label: field.label,
        value: resolvePersonalText(
          entry.personalization,
          item.personal,
          field.key,
          String(field.defaultValue),
        ),
      })) ?? [];

  async function handleDownloadPng() {
    if (!template || downloading) return;
    setDownloading(true);
    try {
      await downloadPersonalizedPng({
        template,
        buyerName,
        buyerTitle,
        personalization: entry.personalization,
      });
    } catch (error) {
      toast?.toast({
        title: "Download fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Die PNG-Datei konnte nicht erzeugt werden.",
        variant: "danger",
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="min-w-0 wrap-anywhere font-bold text-fg">{item.name}</p>
        {item.kind === "name-style" && item.value && (
          <p
            className="min-w-0 wrap-anywhere text-base font-black font-wider uppercase"
            data-coin-name-style={item.value}
            aria-hidden="true"
          >
            {buyerName}
          </p>
        )}
        {item.kind === "name-color" && item.value && (
          <p
            className="min-w-0 wrap-anywhere text-base font-black font-wider uppercase"
            data-coin-name-color={item.value}
            aria-hidden="true"
          >
            {buyerName}
          </p>
        )}
        {entry.text && (
          <p className="min-w-0 wrap-anywhere font-mono text-xs text-fg-dim">
            „{entry.text}“
          </p>
        )}
        {savedTextLines.map((line) => (
          <p
            key={line.key}
            className="min-w-0 wrap-anywhere font-mono text-xs text-fg-dim"
          >
            {line.label}: „{line.value}“
          </p>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {entry.active && (
          <Badge variant="valid">
            {entry.loginEffectMode === "permanent" ? "Aktiv" : "Angelegt"}
          </Badge>
        )}
        {entry.loginEffectMode === "permanent" && (
          <Badge variant="neutral">Dauerhaft</Badge>
        )}
        {entry.loginEffectMode === "once" && (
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
        {own && isPersonalizedDownload && template && (
          <>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="default" type="button">
                  <Eye
                    className="h-3.5 w-3.5"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  Ansehen
                </Button>
              </DialogTrigger>
              <DialogContent size="lg">
                <DialogHeader>
                  <DialogTitle>{item.name}</DialogTitle>
                  <DialogDescription>
                    Persönliche Grafik für {buyerName} ({buyerTitle}).
                  </DialogDescription>
                </DialogHeader>
                <div className="coin-graphic-dialog-frame">
                  <PersonalizedGraphicSvg
                    template={template}
                    buyerName={buyerName}
                    buyerTitle={buyerTitle}
                    personalization={entry.personalization}
                    className="coin-graphic-dialog-svg"
                  />
                </div>
              </DialogContent>
            </Dialog>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              disabled={downloading}
              onClick={() => void handleDownloadPng()}
            >
              <Download
                className="h-3.5 w-3.5"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              {downloading ? "PNG wird erzeugt …" : "Als PNG herunterladen"}
            </Button>
          </>
        )}
        {own && !isPersonalizedDownload && asset && (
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
        {own && item.kind === "spotlight" && !expired && (
          <Button
            size="sm"
            variant="primary"
            type="button"
            onClick={() => setEditorOpen(true)}
          >
            <Palette
              className="h-3.5 w-3.5"
              strokeWidth={2.25}
              aria-hidden="true"
            />
            Tafel gestalten
          </Button>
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
      {own && item.kind === "spotlight" && !expired && (
        <TafelEditorDialog
          open={editorOpen}
          onOpenChange={setEditorOpen}
          entryId={entry.id}
          format={normalizeTafelFormat(item.value)}
          buyerName={buyerName}
          initialText={entry.text ?? ""}
          initialDesign={normalizeTafelDesign(entry.personalization)}
          expiresAt={entry.expiresAt}
        />
      )}
    </li>
  );
}

export function LoginEffectEnabledField({ enabled }: { enabled: boolean }) {
  const id = useId();
  const save = useCoinMutation(setLoginEffectEnabled);
  return (
    <div className="mt-4">
      <label htmlFor={id} className="coin-personal-check">
        <input
          id={id}
          type="checkbox"
          className="coin-personal-checkbox"
          checked={enabled}
          disabled={save.isPending}
          onChange={(event) => save.mutate(event.target.checked)}
        />
        <span>Login-Effekt beim Anmelden zeigen</span>
      </label>
      <p className="mt-2 text-xs text-fg-dim" aria-live="polite">
        {save.error?.message ??
          "Gilt für dauerhafte Effekte auf allen Geräten. Einmalige Effekte zeigen sich weiterhin."}
      </p>
    </div>
  );
}

function ActiveLoginEffectField({
  entries,
}: {
  entries: Account["inventory"];
}) {
  const id = useId();
  const select = useCoinMutation(selectLoginEffect);
  const effects = entries.filter(
    (entry) =>
      entry.loginEffectMode === "permanent" &&
      entry.usedAt === null &&
      Object.hasOwn(loginEffectProducts, entry.item.id),
  );
  const current = effects.find((entry) => entry.active)?.item.id ?? "none";

  return (
    <div className="mt-4">
      <Field
        label="Aktiver Login-Effekt"
        htmlFor={id}
        hint={
          effects.length
            ? "Einmalige Effekte haben beim Login Vorrang."
            : "Dauerhaft gekaufte Effekte stehen hier zur Auswahl."
        }
        error={select.error?.message}
      >
        <Select
          value={current}
          disabled={select.isPending}
          onValueChange={(value) =>
            select.mutate(value === "none" ? null : (value as LoginEffectId))
          }
        >
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Keiner</SelectItem>
            {effects.map(({ item }) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}

export function CoinBalancePanel({ data }: { data: Account }) {
  return (
    <Panel accent="orange" className="p-4 sm:p-6">
      <PanelHeader>
        <PanelTitle>Münzkonto</PanelTitle>
        <Badge variant="accent" className="max-w-full text-left leading-tight">
          <Award
            className="mr-1 h-3.5 w-3.5 shrink-0"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <span className="min-w-0 wrap-anywhere whitespace-normal">
            {data.title}
          </span>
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
      {data.isOwn && <ActiveLoginEffectField entries={data.inventory} />}
      {data.isOwn && (
        <LoginEffectEnabledField enabled={data.loginEffectEnabled !== false} />
      )}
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
            <Trophy className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            Rangliste
          </Link>
        </Button>
      </div>
    </Panel>
  );
}

export function CoinTransferPanel({
  slug,
  data,
}: {
  slug: string;
  data: Account;
}) {
  if (data.isOwn && !data.canAdjust) return null;
  return (
    <Panel className="p-4 sm:p-6">
      <PanelHeader>
        <PanelTitle>Buchung veranlassen</PanelTitle>
      </PanelHeader>
      <div className="grid gap-6 md:grid-cols-2">
        {!data.isOwn && <CoinForm key={slug} slug={slug} />}
        {data.canAdjust && <CoinForm key={`admin-${slug}`} slug={slug} admin />}
      </div>
    </Panel>
  );
}

export function CoinStatementPanel({
  entries,
}: {
  entries: NonNullable<Account["statement"]>;
}) {
  return (
    <Panel className="p-4 sm:p-6">
      <PanelHeader>
        <PanelTitle>Kontoauszug</PanelTitle>
        <span className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-faint">
          {entries.length} {entries.length === 1 ? "Buchung" : "Buchungen"}
        </span>
      </PanelHeader>
      <Statement entries={entries} />
    </Panel>
  );
}

export function CoinInventoryPanel({ data }: { data: Account }) {
  return (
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
            <InventoryRow
              key={entry.id}
              entry={entry}
              own={data.isOwn}
              buyerName={data.name}
              buyerTitle={data.title}
            />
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
      <CoinBalancePanel data={data} />
      <CoinTransferPanel slug={slug} data={data} />
      {data.statement && <CoinStatementPanel entries={data.statement} />}
      <CoinInventoryPanel data={data} />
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
