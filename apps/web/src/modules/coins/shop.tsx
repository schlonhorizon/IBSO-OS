import type { SessionProfile, ShopKind } from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  Frame,
  Megaphone,
  Palette,
  Printer,
  Sparkles,
  Trophy,
  User,
} from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  SegmentedControl,
  Textarea,
  useOptionalToast,
} from "../../ui";
import {
  coinKeys,
  fetchShop,
  purchase,
  type ShopItem,
  useCoinMutation,
} from "./api";

type ShopFilter = "all" | "cosmetic" | "download" | "print" | "effect";

const filterOptions: ReadonlyArray<{ value: ShopFilter; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "cosmetic", label: "Profilschmuck" },
  { value: "download", label: "Downloads" },
  { value: "print", label: "Drucksachen" },
  { value: "effect", label: "Effekte" },
];

const kindLabels: Record<ShopKind, string> = {
  frame: "Profilrahmen",
  "name-color": "Namensfarbe",
  download: "Grafik-Download",
  print: "Druckvorlage",
  confetti: "Login-Effekt",
  spotlight: "Tafel · 24 h",
};

function matchesFilter(item: ShopItem, filter: ShopFilter): boolean {
  if (filter === "all") return true;
  if (filter === "cosmetic") {
    return item.kind === "frame" || item.kind === "name-color";
  }
  if (filter === "effect") {
    return item.kind === "confetti" || item.kind === "spotlight";
  }
  return item.kind === filter;
}

export function assetUrl(value: string | null) {
  return value && /^[a-z0-9-]+\.(?:png|jpe?g|webp)$/.test(value)
    ? `/shop-grafiken/${value}`
    : null;
}

function ShopPreview({ item }: { item: ShopItem }) {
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
          Mustername
        </span>
      </div>
    );
  }

  const Icon =
    item.kind === "print"
      ? Printer
      : item.kind === "confetti"
        ? Sparkles
        : item.kind === "spotlight"
          ? Megaphone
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

function ShopCard({ item, balance }: { item: ShopItem; balance: number }) {
  const textId = useId();
  const [text, setText] = useState("");
  const toast = useOptionalToast();
  const buy = useCoinMutation(
    () => purchase(item.id, item.kind === "spotlight" ? text : undefined),
    () => {
      setText("");
      toast?.toast({
        title: "Kauf verbucht",
        description: item.name,
        variant: "success",
      });
    },
  );
  const asset = item.kind === "download" ? assetUrl(item.value) : null;
  const canAfford = balance >= item.price;

  return (
    <Card className="flex flex-col p-4 sm:p-6" data-shop-item={item.id}>
      <CardHeader className="items-start">
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-faint">
            {kindLabels[item.kind]}
          </p>
          <CardTitle className="wrap-anywhere">{item.name}</CardTitle>
          <CardDescription className="wrap-anywhere">
            {item.description}
          </CardDescription>
        </div>
        <Badge variant="accent">{item.price} Coins</Badge>
      </CardHeader>

      <CardContent className="my-4">
        <ShopPreview item={item} />
      </CardContent>

      <form
        className="mt-auto"
        onSubmit={(event) => {
          event.preventDefault();
          buy.mutate();
        }}
      >
        <CardFooter className="flex-col items-stretch gap-2 pt-0">
          {item.kind === "spotlight" && !item.owned && (
            <Field label="Text für die Tafel" htmlFor={textId} required>
              <Textarea
                id={textId}
                value={text}
                onChange={(event) => setText(event.target.value)}
                maxLength={160}
                placeholder="Deine Durchsage für die nächsten 24 Stunden …"
              />
            </Field>
          )}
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
                Im Inventar
              </>
            ) : buy.isPending ? (
              "Wird verbucht …"
            ) : (
              "Kaufen"
            )}
          </Button>
          {item.owned && asset && (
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
          {buy.error && (
            <p className="text-sm font-medium text-danger" role="alert">
              {buy.error.message}
            </p>
          )}
        </CardFooter>
      </form>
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
            <ShopCard key={item.id} item={item} balance={shop.data.balance} />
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
