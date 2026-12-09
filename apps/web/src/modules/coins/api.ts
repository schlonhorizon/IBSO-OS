import type { AppType } from "@ibso/server";
import {
  type LoginEffectId,
  type PurchaseInput,
  type SessionProfile,
  type TafelDesign,
  teamMemberSchema,
  teamNormSchema,
} from "@ibso/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { hc } from "hono/client";

const api = hc<AppType>("/").api;
const coins = api.coins;

interface ErrorPayload {
  error?: { message?: string };
}

async function readErrorMessage(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as ErrorPayload;
    return body.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

export const coinKeys = {
  all: ["coins"] as const,
  shop: ["coins", "shop"] as const,
  board: ["coins", "board"] as const,
  notices: ["coins", "notices"] as const,
  account: (slug: string) => ["coins", "account", slug] as const,
};

export async function fetchAccount(slug: string) {
  const response = await coins.profiles[":slug"].$get({ param: { slug } });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Münzkonto nicht erreichbar."),
    );
  }
  return response.json();
}

export async function fetchShop() {
  const response = await coins.shop.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "IBSO-Shop nicht erreichbar."),
    );
  }
  return response.json();
}

export async function fetchBoard() {
  const response = await coins.board.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Münztafel nicht erreichbar."),
    );
  }
  return response.json();
}

export async function fetchNotices() {
  const response = await coins.notices.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Meldungen nicht erreichbar."),
    );
  }
  return response.json();
}

export async function acknowledgeNotices(upTo: number) {
  const response = await coins.notices.ack.$post({ json: { upTo } });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Meldung konnte nicht bestätigt werden.",
      ),
    );
  }
}

export type Notices = Awaited<ReturnType<typeof fetchNotices>>;

/** Abfrageintervall für Meldungen und Guthaben (Vorgabe: höchstens 30 s). */
export const noticePollMs = 25_000;

export type Account = Awaited<ReturnType<typeof fetchAccount>>;
export type InventoryEntry = Account["inventory"][number];
export type ShopData = Awaited<ReturnType<typeof fetchShop>>;
export type ShopItem = ShopData["items"][number];
export type Board = Awaited<ReturnType<typeof fetchBoard>>;

export async function purchase(itemId: string, input: PurchaseInput) {
  const response = await coins.shop[":itemId"].$post({
    param: { itemId },
    json: input,
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Kauf konnte nicht verbucht werden.",
      ),
    );
  }
  return response.json();
}

export async function updateTafel(
  id: number,
  text: string,
  design: TafelDesign,
) {
  const response = await coins.inventory[":id"].tafel.$put({
    param: { id: String(id) },
    json: { text, design },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Tafel konnte nicht gespeichert werden.",
      ),
    );
  }
  return response.json();
}

export async function equip(id: number) {
  const response = await coins.inventory[":id"].equip.$post({
    param: { id: String(id) },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Profilschmuck konnte nicht umgeschaltet werden.",
      ),
    );
  }
}

export async function transfer(slug: string, amount: number) {
  const response = await coins.profiles[":slug"].transfer.$post({
    param: { slug },
    json: { amount },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Überweisung konnte nicht verbucht werden.",
      ),
    );
  }
}

export async function adjust(slug: string, amount: number, memo: string) {
  const response = await coins.profiles[":slug"].adjust.$post({
    param: { slug },
    json: { amount, memo },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Korrektur konnte nicht verbucht werden.",
      ),
    );
  }
}

export async function reportVisibility(visible: boolean) {
  const response = await coins.visibility.$post(
    { json: { visible } },
    { init: { keepalive: !visible } },
  );
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Sichtbarkeitsmeldung fehlgeschlagen."),
    );
  }
  return response.json();
}

export async function claimLoginEffect() {
  const response = await coins["login-effect"].claim.$post();
  if (!response.ok) return null;
  const claim = await response.json();
  return claim.effectId && "mode" in claim
    ? { effectId: claim.effectId, mode: claim.mode }
    : null;
}

export async function setLoginEffectEnabled(enabled: boolean) {
  const response = await coins["login-effect"].enabled.$put({
    json: { enabled },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Einstellung konnte nicht gespeichert werden.",
      ),
    );
  }
  return response.json();
}

export async function selectLoginEffect(effectId: LoginEffectId | null) {
  const response = await coins["login-effect"].$put({ json: { effectId } });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Der Login-Effekt konnte nicht gespeichert werden.",
      ),
    );
  }
  return response.json();
}

export async function fetchNormCount(
  profile: Pick<SessionProfile, "id" | "slug" | "name">,
) {
  const response = await api.normen.norms.$get();
  if (!response.ok) {
    throw new Error("Normen konnten nicht geladen werden.");
  }
  const norms = teamNormSchema.array().parse(await response.json());
  const name = profile.name.trim().toLocaleLowerCase("de");
  return norms.filter((norm) =>
    norm.createdById !== null
      ? norm.createdById === profile.id
      : norm.createdByName.trim().toLocaleLowerCase("de") === name,
  ).length;
}

export async function fetchProfileDossier(slug: string) {
  const response = await api.team.profiles[":slug"].$get({ param: { slug } });
  if (!response.ok) return null;
  const parsed = teamMemberSchema.safeParse(await response.json());
  return parsed.success ? parsed.data : null;
}

export function useCoinMutation<T = void, R = unknown>(
  mutationFn: (input: T) => Promise<R>,
  onSuccess?: (result: R) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (result) => {
      onSuccess?.(result);
      await queryClient.invalidateQueries({ queryKey: coinKeys.all });
    },
  });
}
