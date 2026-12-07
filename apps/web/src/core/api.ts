import type { AppType } from "@ibso/server";
import { pingSchema } from "@ibso/shared";
import { hc } from "hono/client";

const api = hc<AppType>("/");

export async function fetchPing() {
  const response = await api.api.ping.$get();
  if (!response.ok) {
    throw new Error("Der Server antwortet nicht.");
  }

  return pingSchema.parse(await response.json());
}
