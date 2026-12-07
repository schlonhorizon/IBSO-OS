import type { AppType } from "@ibso/server";
import { type SessionProfile, teamNormSchema } from "@ibso/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { hc } from "hono/client";

const api = hc<AppType>("/").api;
const coins = api.coins;

async function checked<T>(response: { ok: boolean; json(): Promise<T> }) {
  const result = await response.json();
  if (!response.ok) {
    const body = result as { error?: { message?: string } };
    throw new Error(body.error?.message ?? "Die Münzstelle antwortet nicht.");
  }
  return result;
}

export const coinKeys = {
  all: ["coins"] as const,
  shop: ["coins", "shop"] as const,
  board: ["coins", "board"] as const,
  account: (slug: string) => ["coins", "account", slug] as const,
};

export async function fetchAccount(slug: string) {
  const response = await coins.profiles[":slug"].$get({ param: { slug } });
  if (!response.ok) await checked(response);
  // Errors are thrown above. The status check lets Hono narrow the response.
  if (response.status !== 200) throw new Error("Konto nicht erreichbar.");
  return response.json();
}

export type Account = Awaited<ReturnType<typeof fetchAccount>>;
export type InventoryEntry = Account["inventory"][number];
export type Board = Awaited<ReturnType<typeof fetchBoard>>;

export async function fetchShop() {
  return checked(await coins.shop.$get());
}

export async function fetchBoard() {
  return checked(await coins.board.$get());
}

export async function purchase(itemId: string, text?: string) {
  await checked(await coins.shop[":itemId"].$post({ param: { itemId }, json: { text } }));
}

export async function equip(id: number) {
  await checked(await coins.inventory[":id"].equip.$post({ param: { id: String(id) } }));
}

export async function transfer(slug: string, amount: number) {
  await checked(await coins.profiles[":slug"].transfer.$post({ param: { slug }, json: { amount } }));
}

export async function adjust(slug: string, amount: number, memo: string) {
  await checked(await coins.profiles[":slug"].adjust.$post({ param: { slug }, json: { amount, memo } }));
}

export async function reportVisibility(visible: boolean) {
  return checked(await coins.visibility.$post({ json: { visible } }, { init: { keepalive: !visible } }));
}

export async function claimLoginEffect() {
  const response = await coins.confetti.$post();
  if (response.ok && (await response.json()).confetti) return "confetti" as const;
}

export async function fetchNormCount(profile: Pick<SessionProfile, "id" | "slug" | "name">) {
  const response = await api.normen.norms.$get();
  const norms = teamNormSchema.array().parse(await checked(response));
  const name = profile.name.trim().toLocaleLowerCase("de");
  return norms.filter((norm) =>
    norm.createdById !== null ? norm.createdById === profile.id
      : norm.createdByName.trim().toLocaleLowerCase("de") === name,
  ).length;
}

export function useCoinMutation<T>(mutationFn: (input: T) => Promise<void>, onSuccess?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      onSuccess?.();
      await queryClient.invalidateQueries({ queryKey: coinKeys.all });
    },
  });
}
