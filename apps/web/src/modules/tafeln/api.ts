import {
  type TafelDataSnapshot,
  tafelNormListSchema,
  tafelProfileListSchema,
  tafelSeriesListSchema,
} from "@ibso/shared";

interface SafeParser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

export const EMPTY_TAFEL_DATA: TafelDataSnapshot = {
  norms: [],
  series: [],
  profiles: [],
};

async function fetchJsonSafe<T>(
  url: string,
  schema: SafeParser<T>,
  fallback: T,
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  try {
    const response = await fetchFn(url, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return fallback;
    }
    const json: unknown = await response.json();
    const parsed = schema.safeParse(json);
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchTafelData(
  fetchFn: typeof fetch = fetch,
): Promise<TafelDataSnapshot> {
  const [norms, series, profiles] = await Promise.all([
    fetchJsonSafe("/api/normen/norms", tafelNormListSchema, [], fetchFn),
    fetchJsonSafe("/api/normen/series", tafelSeriesListSchema, [], fetchFn),
    fetchJsonSafe("/api/team/profiles", tafelProfileListSchema, [], fetchFn),
  ]);

  return { norms, series, profiles };
}
