import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShoppingBasket } from "lucide-react";
import { useId, useState } from "react";
import { Link } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import {
  Badge, Button, Card, CardDescription, CardFooter, CardHeader, CardTitle,
  EmptyState, ErrorState, Field, LoadingState, Textarea, useOptionalToast,
} from "../../ui";
import { coinKeys, fetchShop, purchase, useCoinMutation } from "./api";
import type { SessionProfile } from "@ibso/shared";

type ShopItem = Awaited<ReturnType<typeof fetchShop>>["items"][number];

export function assetUrl(value: string | null) {
  return value && /^[a-z0-9-]+\.(?:png|jpe?g|webp)$/.test(value) ? `/shop-grafiken/${value}` : null;
}

function ShopCard({ item }: { item: ShopItem }) {
  const textId = useId();
  const [text, setText] = useState("");
  const toast = useOptionalToast();
  const buy = useCoinMutation(() => purchase(item.id, item.kind === "spotlight" ? text : undefined), () => {
    setText("");
    toast?.toast({ title: "Kauf verbucht", description: item.name, variant: "success" });
  });
  const image = item.kind === "download" ? assetUrl(item.value) : null;

  return (
    <Card className="flex flex-col p-4 sm:p-6">
      <CardHeader>
        <div>
          <CardTitle>{item.name}</CardTitle>
          <CardDescription>{item.description}</CardDescription>
        </div>
        <Badge variant="accent">{item.price} Coins</Badge>
      </CardHeader>
      {image && (
        <img src={image} alt="" className="aspect-video w-full border border-line-soft bg-bg object-contain" loading="lazy" />
      )}
      <form className="mt-auto" onSubmit={(event) => {
        event.preventDefault();
        buy.mutate();
      }}>
        <CardFooter className="flex-col items-stretch">
          {item.kind === "spotlight" && !item.owned && (
            <Field label="Text für die Tafel" htmlFor={textId} required>
              <Textarea id={textId} value={text} onChange={(event) => setText(event.target.value)} maxLength={160} />
            </Field>
          )}
          <Button type="submit" disabled={item.owned || buy.isPending} variant={item.owned ? "ghost" : "primary"}>
            {item.owned ? "Im Inventar" : buy.isPending ? "Wird verbucht …" : "Kaufen"}
          </Button>
          {buy.error && <p className="text-sm text-danger" role="alert">{buy.error.message}</p>}
        </CardFooter>
      </form>
    </Card>
  );
}

export function ShopPage() {
  const shop = useQuery({ queryKey: coinKeys.shop, queryFn: fetchShop, refetchInterval: 60_000 });
  const profile = useQueryClient().getQueryData<SessionProfile>(sessionQueryKey);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-black font-wider uppercase text-fg sm:text-5xl">IBSO-Shop</h1>
        {shop.data && <Badge variant="accent">Guthaben · {shop.data.balance} Coins</Badge>}
        <div className="flex flex-wrap gap-2">
          {profile && <Button asChild variant="secondary"><Link to={`/profil/${profile.slug}#muenzkonto`}>Mein Inventar</Link></Button>}
          <Button asChild variant="secondary"><Link to="/muenztafel">Rangliste</Link></Button>
        </div>
      </header>
      {shop.isPending ? <LoadingState label="Warenliste wird geladen …" /> : shop.isError ? (
        <ErrorState title="Shop nicht erreichbar" message={shop.error.message} onRetry={() => void shop.refetch()} />
      ) : shop.data.items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shop.data.items.map((item) => <ShopCard key={item.id} item={item} />)}
        </div>
      ) : <EmptyState icon={ShoppingBasket} title="Keine Artikel gelistet" />}
    </div>
  );
}
