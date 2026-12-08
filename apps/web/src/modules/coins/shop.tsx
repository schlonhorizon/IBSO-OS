import {
  cleanTafelText,
  coinRules,
  defaultPersonalValues,
  defaultTafelDesign,
  type LoginEffectMode,
  normalizeTafelDesign,
  normalizeTafelFormat,
  type PersonalField,
  type PersonalValues,
  personalTextMaxLength,
  type SessionProfile,
  type ShopKind,
  type TafelDesign,
  tafelTextMaxLength,
} from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  Eye,
  Frame,
  Palette,
  Printer,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";
import { ownSkinsQueryKey } from "../../core/api";
import { sessionQueryKey } from "../../core/auth/gate";
import { TafelPreview } from "../../core/tafel-slot";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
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
  SegmentedControl,
  Textarea,
  useOptionalToast,
} from "../../ui";
import {
  coinKeys,
  fetchShop,
  purchase,
  type ShopData,
  type ShopItem,
  useCoinMutation,
} from "./api";
import {
  downloadPersonalizedPng,
  type GraphicTemplateId,
  PersonalizedGraphicSvg,
  resolveGraphicTemplate,
} from "./graphics";
import {
  EmployeeCertificateSheet,
  ParkingPermitSheet,
  resolvePersonalText,
  SickNoteSheet,
} from "./print";
import { TafelEditorDialog, tafelFormatLabel } from "./tafel-editor";

type ShopFilter = "all" | "cosmetic" | "download" | "print" | "effect" | "skin";
type ShopBuyer = ShopData["buyer"];

const previewDate = new Intl.DateTimeFormat("de-DE", { dateStyle: "long" });

const filterOptions: ReadonlyArray<{ value: ShopFilter; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "cosmetic", label: "Profilschmuck" },
  { value: "download", label: "Downloads" },
  { value: "print", label: "Drucksachen" },
  { value: "effect", label: "Effekte" },
  { value: "skin", label: "Anmelde-Skins" },
];

const kindLabels: Record<ShopKind, string> = {
  frame: "Profilrahmen",
  "name-color": "Namensfarbe",
  "name-style": "Namensstil",
  download: "Grafik-Download",
  print: "Druckvorlage",
  confetti: "Login-Effekt",
  "login-effect": "Login-Effekt",
  skin: "Anmelde-Skin",
  spotlight: "Tafel · 24 h",
};

function matchesFilter(item: ShopItem, filter: ShopFilter): boolean {
  if (filter === "all") return true;
  if (filter === "cosmetic") {
    return (
      item.kind === "frame" ||
      item.kind === "name-color" ||
      item.kind === "name-style"
    );
  }
  if (filter === "effect") {
    return item.kind === "login-effect" || item.kind === "spotlight";
  }
  return item.kind === filter;
}

export function assetUrl(value: string | null) {
  return value && /^[a-z0-9-]+\.(?:png|jpe?g|webp)$/.test(value)
    ? `/shop-grafiken/${value}`
    : null;
}

function PrintMiniPreview({
  item,
  buyer,
  personalization,
}: {
  item: ShopItem;
  buyer: ShopBuyer;
  personalization: PersonalValues;
}) {
  const firstTextField = item.personal?.find((field) => field.type === "text");
  const textPreview = firstTextField
    ? resolvePersonalText(
        personalization,
        item.personal,
        firstTextField.key,
        String(firstTextField.defaultValue),
      )
    : null;

  return (
    <div className="coin-print-mini-preview">
      <div className="coin-print-hazard" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-accent">
          Vorschau · {item.name}
        </p>
        <p className="truncate text-sm font-black font-wider uppercase text-fg">
          {buyer.name}
        </p>
        {textPreview && (
          <p className="line-clamp-2 wrap-anywhere font-mono text-xs text-fg-dim">
            „{textPreview}“
          </p>
        )}
      </div>
      <p className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint">
        {buyer.title}
      </p>
    </div>
  );
}

function ShopPreview({
  item,
  buyer,
  template,
  personalization,
  spotlightText,
  spotlightDesign,
}: {
  item: ShopItem;
  buyer: ShopBuyer;
  template: GraphicTemplateId | null;
  personalization: PersonalValues;
  spotlightText: string;
  spotlightDesign: TafelDesign;
}) {
  if (item.kind === "skin" && item.value) {
    return (
      <div className="skin-preview" data-skin={item.value} aria-hidden="true">
        <div className="skin-preview-panel">
          <div className="skin-titlebar">Anmeldung</div>
          <div className="skin-preview-keys">
            {[1, 2, 3, 4, 5, 6].map((key) => (
              <span className="pinpad-keycap" key={key}>
                {key}
              </span>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (item.kind === "spotlight") {
    return (
      <TafelPreview
        format={normalizeTafelFormat(item.value)}
        text={spotlightText}
        buyerName={buyer.name}
        design={spotlightDesign}
      />
    );
  }
  if (item.kind === "download" && item.personal && template) {
    return (
      <div className="overflow-hidden border border-line-soft bg-bg">
        <PersonalizedGraphicSvg
          template={template}
          buyerName={buyer.name}
          buyerTitle={buyer.title}
          personalization={personalization}
          className="aspect-video w-full object-contain"
        />
      </div>
    );
  }

  if (item.kind === "download") {
    const image = assetUrl(item.value);
    if (!image) return null;
    return (
      <div className="overflow-hidden border border-line-soft bg-bg">
        <img
          src={image}
          alt={`Vorschau: ${item.name}`}
          className="aspect-video w-full object-contain"
          loading="lazy"
        />
      </div>
    );
  }

  if (item.kind === "print" && item.personal) {
    return (
      <PrintMiniPreview
        item={item}
        buyer={buyer}
        personalization={personalization}
      />
    );
  }

  if (item.kind === "frame" && item.value) {
    return (
      <div className="coin-frame-preview" aria-hidden="true">
        <div className="coin-frame-sample" data-coin-frame={item.value}>
          IB
        </div>
      </div>
    );
  }

  if (item.kind === "name-color" && item.value) {
    return (
      <div className="coin-frame-preview" aria-hidden="true">
        <span
          className="text-xl font-black font-wider uppercase"
          data-coin-name-color={item.value}
        >
          {buyer.name || "Mustername"}
        </span>
      </div>
    );
  }

  if (item.kind === "name-style" && item.value) {
    return (
      <div className="coin-frame-preview" aria-hidden="true">
        <span
          className="text-xl font-black font-wider uppercase"
          data-coin-name-style={item.value}
        >
          {buyer.name || "Mustername"}
        </span>
      </div>
    );
  }

  const Icon =
    item.kind === "print"
      ? Printer
      : item.kind === "login-effect" || item.kind === "name-style"
        ? Sparkles
        : item.kind === "frame"
          ? Frame
          : item.kind === "name-color"
            ? Palette
            : Download;

  return (
    <div
      className="coin-frame-preview flex flex-col gap-2 text-fg-dim"
      aria-hidden="true"
    >
      <Icon className="h-8 w-8 text-accent" strokeWidth={2.25} />
      <span className="font-mono text-xs font-bold uppercase tracking-[0.1em]">
        {kindLabels[item.kind]}
      </span>
    </div>
  );
}

function PersonalizationFields({
  fields,
  values,
  onChange,
  idPrefix,
}: {
  fields: readonly PersonalField[];
  values: PersonalValues;
  onChange: (key: string, value: string | boolean) => void;
  idPrefix: string;
}) {
  return (
    <div className="space-y-2">
      {fields.map((field) => {
        const inputId = `${idPrefix}-${field.key}`;
        if (field.type === "boolean") {
          const checked =
            typeof values[field.key] === "boolean"
              ? (values[field.key] as boolean)
              : Boolean(field.defaultValue);
          return (
            <label
              key={field.key}
              htmlFor={inputId}
              className="coin-personal-check"
            >
              <input
                id={inputId}
                type="checkbox"
                className="coin-personal-checkbox"
                checked={checked}
                onChange={(event) => onChange(field.key, event.target.checked)}
              />
              <span>{field.label}</span>
            </label>
          );
        }
        const limit = field.maxLength ?? personalTextMaxLength;
        const currentValue =
          typeof values[field.key] === "string"
            ? (values[field.key] as string)
            : String(field.defaultValue);
        return (
          <Field
            key={field.key}
            label={field.label}
            htmlFor={inputId}
            hint={`${currentValue.length} / ${limit} Zeichen`}
          >
            <Input
              id={inputId}
              value={currentValue}
              onChange={(event) => onChange(field.key, event.target.value)}
              maxLength={limit}
              placeholder={field.placeholder ?? String(field.defaultValue)}
            />
          </Field>
        );
      })}
    </div>
  );
}

function PrintPreviewContent({
  item,
  buyer,
  personalization,
}: {
  item: ShopItem;
  buyer: ShopBuyer;
  personalization: PersonalValues;
}) {
  const today = previewDate.format(new Date());
  if (item.value === "sick-note") {
    return (
      <SickNoteSheet
        name={buyer.name}
        personnelNumber="IBSO-VORSCHAU"
        today={today}
        reason={resolvePersonalText(
          personalization,
          item.personal,
          "reason",
          "Bin 24/7 am Kotzen.",
        )}
      />
    );
  }
  if (item.value === "parking-permit") {
    return (
      <ParkingPermitSheet
        name={buyer.name}
        title={buyer.title}
        personnelNumber="IBSO-VORSCHAU"
        clearance="Stufe 1 von 5"
        today={today}
        vehicle={resolvePersonalText(
          personalization,
          item.personal,
          "vehicle",
          "Werks-LKW · Schlepper · Explorermobil",
        )}
      />
    );
  }
  if (item.value === "employee") {
    return (
      <EmployeeCertificateSheet
        account={{
          name: buyer.name,
          title: buyer.title,
          nameColor: null,
          nameStyle: null,
          earned: 0,
          balance: 0,
        }}
        personnelNumber="IBSO-VORSCHAU"
        roleTitle=""
        normCount={0}
        today={today}
        award={resolvePersonalText(
          personalization,
          item.personal,
          "award",
          "Amtliche Auszeichnung der Intergalaktischen Münzstelle",
        )}
      />
    );
  }
  return (
    <article className="coin-print-sheet space-y-4 p-6">
      <div className="coin-print-hazard" aria-hidden="true" />
      <h2 className="text-2xl font-black font-wider uppercase">{item.name}</h2>
      <p className="font-mono text-sm">
        Ausgestellt für {buyer.name} ({buyer.title}) am {today}.
      </p>
    </article>
  );
}

function ShopCard({
  item,
  balance,
  buyer,
}: {
  item: ShopItem;
  balance: number;
  buyer: ShopBuyer;
}) {
  const fieldPrefix = useId();
  const [text, setText] = useState("");
  const [personalValues, setPersonalValues] = useState<PersonalValues>(() =>
    defaultPersonalValues(item.personal),
  );
  const [downloading, setDownloading] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [justBoughtTafel, setJustBoughtTafel] = useState<{
    id: number;
    text: string;
    design: TafelDesign;
  } | null>(null);
  const toast = useOptionalToast();
  const queryClient = useQueryClient();
  const template =
    item.kind === "download"
      ? resolveGraphicTemplate(item.id, item.value)
      : null;
  const isPersonalizedDownload = Boolean(
    item.kind === "download" && item.personal && template,
  );
  const activePersonalization: PersonalValues = item.owned
    ? (item.ownedPersonalization ?? defaultPersonalValues(item.personal))
    : personalValues;
  const spotlightFormat = normalizeTafelFormat(item.value);
  const ownedTafelDesign = normalizeTafelDesign(item.ownedPersonalization);
  const activeTafelEntryId = item.ownedEntryId ?? justBoughtTafel?.id ?? null;
  const activeTafelText =
    item.owned && item.ownedText
      ? item.ownedText
      : (justBoughtTafel?.text ?? text);
  const activeTafelDesign = item.owned
    ? ownedTafelDesign
    : (justBoughtTafel?.design ?? defaultTafelDesign);

  const buy = useCoinMutation(
    (loginEffectMode?: LoginEffectMode) =>
      purchase(item.id, {
        text: item.kind === "spotlight" ? text.trim() : undefined,
        personalization: item.personal ? personalValues : undefined,
        design: item.kind === "spotlight" ? defaultTafelDesign : undefined,
        loginEffectMode,
      }),
    (created) => {
      if (item.kind === "skin") {
        void queryClient.invalidateQueries({ queryKey: ownSkinsQueryKey });
      }
      const boughtText = cleanTafelText(text);
      setText("");
      toast?.toast({
        title: "Kauf verbucht",
        description: item.name,
        variant: "success",
      });
      if (
        item.kind === "spotlight" &&
        created &&
        typeof created.id === "number"
      ) {
        setJustBoughtTafel({
          id: created.id,
          text: boughtText,
          design: defaultTafelDesign,
        });
        setEditorOpen(true);
      }
    },
  );
  const asset = item.kind === "download" ? assetUrl(item.value) : null;
  const canAfford = balance >= item.price;

  async function handleDownloadPng() {
    if (!template || downloading) return;
    setDownloading(true);
    try {
      await downloadPersonalizedPng({
        template,
        buyerName: buyer.name,
        buyerTitle: buyer.title,
        personalization: activePersonalization,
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
    <Card className="flex flex-col p-4 sm:p-6" data-shop-item={item.id}>
      <CardHeader className="items-start">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-faint">
              {kindLabels[item.kind]}
            </p>
            {item.kind === "spotlight" && (
              <Badge variant="neutral">
                {tafelFormatLabel(spotlightFormat)}
              </Badge>
            )}
            {item.personal && <Badge variant="neutral">Persönlich</Badge>}
          </div>
          <CardTitle className="wrap-anywhere">{item.name}</CardTitle>
          <CardDescription className="wrap-anywhere">
            {item.description}
          </CardDescription>
        </div>
        {item.kind !== "login-effect" && (
          <Badge variant="accent">{item.price} Coins</Badge>
        )}
      </CardHeader>

      <CardContent className="my-4 space-y-2">
        <ShopPreview
          item={item}
          buyer={buyer}
          template={template}
          personalization={activePersonalization}
          spotlightText={activeTafelText}
          spotlightDesign={activeTafelDesign}
        />
        {(isPersonalizedDownload ||
          (item.kind === "print" && item.personal)) && (
          <Dialog>
            <DialogTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                type="button"
                className="w-full"
              >
                <Eye
                  className="h-3.5 w-3.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Vorschau vergrößern
              </Button>
            </DialogTrigger>
            <DialogContent size="lg">
              <DialogHeader>
                <DialogTitle>{item.name}</DialogTitle>
                <DialogDescription>
                  Persönliche Vorschau für {buyer.name} ({buyer.title}).
                </DialogDescription>
              </DialogHeader>
              {isPersonalizedDownload && template ? (
                <div className="coin-graphic-dialog-frame">
                  <PersonalizedGraphicSvg
                    template={template}
                    buyerName={buyer.name}
                    buyerTitle={buyer.title}
                    personalization={activePersonalization}
                    className="coin-graphic-dialog-svg"
                  />
                </div>
              ) : (
                <PrintPreviewContent
                  item={item}
                  buyer={buyer}
                  personalization={activePersonalization}
                />
              )}
            </DialogContent>
          </Dialog>
        )}
      </CardContent>

      <form
        className="mt-auto"
        onSubmit={(event) => {
          event.preventDefault();
          if (item.kind !== "login-effect") buy.mutate(undefined);
        }}
      >
        <CardFooter className="flex-col items-stretch gap-2 pt-0">
          {item.kind === "spotlight" && !item.owned && (
            <Field
              label="Text für die Tafel"
              htmlFor={`${fieldPrefix}-text`}
              required
              hint={`${cleanTafelText(text).length} / ${tafelTextMaxLength} Zeichen · Farben & Muster nach dem Kauf gestaltbar`}
            >
              <Textarea
                id={`${fieldPrefix}-text`}
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={tafelTextMaxLength}
                placeholder="Deine Durchsage für die nächsten 24 Stunden …"
              />
            </Field>
          )}
          {item.personal && item.personal.length > 0 && !item.owned && (
            <PersonalizationFields
              fields={item.personal}
              values={personalValues}
              idPrefix={fieldPrefix}
              onChange={(key, value) =>
                setPersonalValues((prev) => ({ ...prev, [key]: value }))
              }
            />
          )}
          {item.kind === "login-effect" ? (
            <>
              {item.owned ? (
                <Badge variant="neutral">Einmalig im Inventar</Badge>
              ) : (
                <Button
                  type="button"
                  disabled={buy.isPending}
                  onClick={() => buy.mutate("once")}
                >
                  Einmalig kaufen · {coinRules.prices.loginEffect.once} Coins
                </Button>
              )}
              {item.ownsPermanentEffect ? (
                <Badge variant="valid">Dauerhaft im Inventar</Badge>
              ) : (
                <Button
                  type="button"
                  disabled={buy.isPending}
                  onClick={() => buy.mutate("permanent")}
                >
                  Dauerhaft kaufen · {coinRules.prices.loginEffect.permanent}{" "}
                  Coins
                </Button>
              )}
            </>
          ) : (
            <Button
              type="submit"
              disabled={item.owned || buy.isPending}
              variant={item.owned ? "ghost" : canAfford ? "primary" : "default"}
            >
              {item.owned ? (
                <>
                  <Check
                    className="h-4 w-4"
                    strokeWidth={2.5}
                    aria-hidden="true"
                  />
                  {item.kind === "skin" ? "Freigeschaltet" : "Im Inventar"}
                </>
              ) : buy.isPending ? (
                "Wird verbucht …"
              ) : (
                "Kaufen"
              )}
            </Button>
          )}
          {item.owned && item.kind === "skin" && (
            <p className="text-sm text-fg-dim">
              Aktivierung im Profilmenü unter „Anmelde-Skin“.
            </p>
          )}
          {item.owned && isPersonalizedDownload && (
            <Button
              size="sm"
              variant="default"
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
          )}
          {item.owned && !isPersonalizedDownload && asset && (
            <Button size="sm" variant="default" asChild>
              <a href={asset} target="_blank" rel="noopener noreferrer">
                <Download
                  className="h-3.5 w-3.5"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Grafik öffnen
              </a>
            </Button>
          )}
          {item.owned && item.kind === "print" && (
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
          {item.owned &&
            item.kind === "spotlight" &&
            activeTafelEntryId !== null && (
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
          {buy.error && (
            <p className="text-sm font-medium text-danger" role="alert">
              {buy.error.message}
            </p>
          )}
        </CardFooter>
      </form>
      {item.kind === "spotlight" && activeTafelEntryId !== null && (
        <TafelEditorDialog
          open={editorOpen}
          onOpenChange={setEditorOpen}
          entryId={activeTafelEntryId}
          format={spotlightFormat}
          buyerName={buyer.name}
          initialText={activeTafelText}
          initialDesign={activeTafelDesign}
          expiresAt={item.ownedExpiresAt}
        />
      )}
    </Card>
  );
}

export function ShopPage() {
  const [filter, setFilter] = useState<ShopFilter>("all");
  const shop = useQuery({
    queryKey: coinKeys.shop,
    queryFn: fetchShop,
    refetchInterval: 60_000,
  });
  const profile =
    useQueryClient().getQueryData<SessionProfile>(sessionQueryKey);
  const visibleItems =
    shop.data?.items.filter((item) => matchesFilter(item, filter)) ?? [];

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
              Intergalaktische Münzstelle
            </p>
            <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-5xl">
              IBSO-Shop
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {shop.data && (
              <Badge variant="accent">
                Guthaben · {shop.data.balance} Coins
              </Badge>
            )}
            {profile && (
              <Button asChild variant="default">
                <Link to={`/profil/${profile.slug}#muenzkonto`}>
                  <User
                    className="h-4 w-4"
                    strokeWidth={2.25}
                    aria-hidden="true"
                  />
                  Mein Inventar
                </Link>
              </Button>
            )}
            <Button asChild variant="default">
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
        </div>

        <SegmentedControl
          ariaLabel="Artikel filtern"
          options={filterOptions}
          value={filter}
          onValueChange={setFilter}
        />
      </header>

      {shop.isPending ? (
        <LoadingState label="Warenliste wird geladen …" />
      ) : shop.isError ? (
        <ErrorState
          title="Shop nicht erreichbar"
          message={shop.error.message}
          onRetry={() => void shop.refetch()}
        />
      ) : visibleItems.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <ShopCard
              key={item.id}
              item={item}
              balance={shop.data.balance}
              buyer={shop.data.buyer}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Keine Artikel gelistet"
          description="In dieser Kategorie sind derzeit keine Waren eingetragen."
        />
      )}
    </div>
  );
}
