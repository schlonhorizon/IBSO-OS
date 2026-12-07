import type { AppType } from "@ibso/server";
import {
  type TafelDataSnapshot,
  type TafelNorm,
  type TafelProfile,
  type TafelSeries,
  tafelNormListSchema,
  tafelProfileListSchema,
  tafelSeriesListSchema,
} from "@ibso/shared";
import type { Hono } from "hono";
import { hc } from "hono/client";
import type { BlankInput } from "hono/types";

/**
 * Die Fremdmodul-Routen `/api/normen/*` (#5) und `/api/team/*` (#6) sind auf `main`
 * noch nicht gemergt und fehlen deshalb vorübergehend im zentralen `AppType` aus
 * `@ibso/server`. Bis zum Merge von #5 und #6 nutzt dieses Modul einen lokal
 * typisierten Hono-Client-Vertrag (gemäß docs/ARCHITECTURE.md §8) kombiniert mit
 * strikter Zod-Validierung (`safeParse`) auf Basis von `@ibso/shared`. Sobald #5
 * und #6 auf `main` gemergt sind, können diese Routen direkt über `hc<AppType>`
 * aufgerufen werden.
 */
type TafelnExternalRoutes = Hono<
  Record<string, never>,
  {
    "/api/normen/norms": {
      $get: {
        input: BlankInput;
        output: TafelNorm[];
        outputFormat: "json";
        status: 200;
      };
    };
    "/api/normen/series": {
      $get: {
        input: BlankInput;
        output: TafelSeries[];
        outputFormat: "json";
        status: 200;
      };
    };
    "/api/team/profiles": {
      $get: {
        input: BlankInput;
        output: TafelProfile[];
        outputFormat: "json";
        status: 200;
      };
    };
  }
>;

// Verknüpft den lokalen Vertrag mit AppType, damit beim Umstieg auf das
// gemergte AppType dieselbe Client-Struktur erhalten bleibt.
type _AppTypeAnchor = AppType;
export type TafelnApiClient = ReturnType<typeof hc<TafelnExternalRoutes>>;

interface SafeParser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

export const EMPTY_TAFEL_DATA: TafelDataSnapshot = {
  norms: null,
  series: null,
  profiles: null,
};

async function readValidatedJson<T>(
  request: () => Promise<Response>,
  schema: SafeParser<T>,
): Promise<T | null> {
  try {
    const response = await request();
    if (!response.ok) {
      return null;
    }
    const json: unknown = await response.json();
    const parsed = schema.safeParse(json);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function fetchTafelData(
  fetchFn: typeof fetch = fetch,
): Promise<TafelDataSnapshot> {
  const client: TafelnApiClient = hc<TafelnExternalRoutes>("/", {
    fetch: fetchFn,
    headers: { Accept: "application/json" },
  });

  const [norms, series, profiles] = await Promise.all([
    readValidatedJson(
      () => client.api.normen.norms.$get(),
      tafelNormListSchema,
    ),
    readValidatedJson(
      () => client.api.normen.series.$get(),
      tafelSeriesListSchema,
    ),
    readValidatedJson(
      () => client.api.team.profiles.$get(),
      tafelProfileListSchema,
    ),
  ]);

  return { norms, series, profiles };
}
