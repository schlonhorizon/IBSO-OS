import type { AppType } from "@ibso/server";
import { pingSchema, type SessionProfile } from "@ibso/shared";
import { hc } from "hono/client";

const api = hc<AppType>("/");
const auth = api.api.auth;

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly lockedUntil?: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function readAuthError(response: Pick<Response, "status" | "json">) {
  const body = await response.json().catch(() => undefined);
  return new AuthError(
    body?.error?.message ?? "Der Anmeldedienst antwortet nicht wie erwartet.",
    response.status,
    body?.lockedUntil,
    body?.error?.code,
  );
}

export function authMessage(error: unknown) {
  return error instanceof AuthError
    ? error.message
    : "Der Anmeldedienst ist nicht erreichbar. Bitte erneut versuchen.";
}

export async function fetchSession(
  signal?: AbortSignal,
): Promise<SessionProfile | null> {
  const response = await auth.me.$get(undefined, { init: { signal } });
  if (!response.ok) throw await readAuthError(response);
  const session = await response.json();
  return session.authenticated ? session.profile : null;
}

export async function fetchLoginProfiles(signal?: AbortSignal) {
  const response = await auth.profiles.$get(undefined, { init: { signal } });
  if (!response.ok) throw await readAuthError(response);
  return (await response.json()).profiles;
}

export async function login(slug: string, pin: string) {
  const response = await auth.login.$post({ json: { slug, pin } });
  if (!response.ok) throw await readAuthError(response);
  return (await response.json()).profile;
}

export async function logout() {
  const response = await auth.logout.$post();
  if (response.ok) return;
  const error = await readAuthError(response);
  if (error.code !== "session_required") throw error;
}

export async function updatePin(pin: string, currentPin?: string) {
  const response = await auth.pin.$post({ json: { pin, currentPin } });
  if (!response.ok) throw await readAuthError(response);
  return (await response.json()).profile;
}

export async function createProfile(name: string, pin: string, photo: string) {
  const response = await auth.admin.profiles.$post({
    json: { name, pin, photo },
  });
  if (!response.ok) throw await readAuthError(response);
}

export async function resetPin(slug: string, pin: string) {
  const response = await auth.admin.profiles[":slug"]["reset-pin"].$post({
    param: { slug },
    json: { pin },
  });
  if (!response.ok) throw await readAuthError(response);
  return (await response.json()).signedOut;
}

export async function unlockProfile(slug: string) {
  const response = await auth.admin.profiles[":slug"].unlock.$post({
    param: { slug },
  });
  if (!response.ok) throw await readAuthError(response);
}

export async function fetchPing() {
  const response = await api.api.ping.$get();
  if (!response.ok) {
    throw new Error("Der Server antwortet nicht.");
  }

  return pingSchema.parse(await response.json());
}

export async function resetGame(
  area: import("@ibso/shared").ResetArea,
  confirmation: string,
) {
  const response = await auth.admin.reset.$post({
    json: { area, confirmation },
  });
  if (!response.ok) throw await readAuthError(response);
  return response.json();
}

export const ownSkinsQueryKey = ["own-skins"];

export async function fetchOwnSkins() {
  const response = await auth.skins.$get();
  if (!response.ok) throw await readAuthError(response);
  return response.json();
}

export async function selectOwnSkin(skin: string) {
  const response = await auth.skin.$put({ json: { skin } });
  if (!response.ok) throw await readAuthError(response);
  return response.json();
}
