import type { AppType } from "@ibso/server";
import {
  type TeamMember,
  type TeamNorm,
  type TeamStatus,
  teamMemberSchema,
  teamNormSchema,
  type UpdateProfileDetailsInput,
} from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { hc } from "hono/client";
import type { BadgeVariant } from "../../ui";

export type { TeamNorm };

const api = hc<AppType>("/", {
  fetch: (input: RequestInfo | URL, init?: RequestInit) =>
    globalThis.fetch(input, init),
});

async function readErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = (await response.json()) as {
      error?: { message?: string };
    };
    if (typeof payload?.error?.message === "string" && payload.error.message) {
      return payload.error.message;
    }
  } catch {
    // Fallback below when response is not JSON
  }
  return fallback;
}

export async function fetchTeamMembers(): Promise<TeamMember[]> {
  const response = await api.api.team.profiles.$get();
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Mitarbeiterdaten konnten nicht geladen werden.",
      ),
    );
  }
  return teamMemberSchema.array().parse(await response.json());
}

export async function fetchTeamMember(slug: string): Promise<TeamMember> {
  const response = await api.api.team.profiles[":slug"].$get({
    param: { slug },
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Das Profil konnte nicht geladen werden.",
      ),
    );
  }
  return teamMemberSchema.parse(await response.json());
}

export async function updateTeamMember(
  slug: string,
  input: UpdateProfileDetailsInput,
): Promise<TeamMember> {
  const response = await api.api.team.profiles[":slug"].$put({
    param: { slug },
    json: input,
  });
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Akte konnte nicht gespeichert werden.",
      ),
    );
  }
  return teamMemberSchema.parse(await response.json());
}

/**
 * Lädt Normen über die Normen-API (/api/normen/norms).
 * HTTP 404 ergibt eine leere Liste; ungültige Nutzdaten sowie HTTP- oder
 * Netzwerkfehler werden mit klarer Fehlermeldung weitergeleitet.
 */
export async function fetchTeamNorms(): Promise<TeamNorm[]> {
  const response = await api.api.normen.norms.$get();
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error(
      await readErrorMessage(
        response,
        "Die Normen konnten nicht geladen werden.",
      ),
    );
  }
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new Error("Die Normen-Antwort hatte ein unerwartetes Format.");
  }
  const parsed = teamNormSchema.array().safeParse(payload);
  if (!parsed.success) {
    throw new Error("Die Normen-Antwort enthält ungültige Einträge.");
  }
  return parsed.data;
}

export function useTeamMembers() {
  return useQuery({
    queryKey: ["team", "profiles"],
    queryFn: fetchTeamMembers,
  });
}

export function useTeamMember(slug: string | undefined) {
  return useQuery({
    queryKey: ["team", "profile", slug ?? ""],
    queryFn: () => fetchTeamMember(slug ?? ""),
    enabled: Boolean(slug),
  });
}

export function useTeamNorms() {
  return useQuery({
    queryKey: ["team", "norms"],
    queryFn: fetchTeamNorms,
  });
}

export function normMatchesMember(
  norm: TeamNorm,
  member: Pick<TeamMember, "id" | "slug" | "name">,
): boolean {
  if (norm.createdById !== null && norm.createdById === member.id) {
    return true;
  }
  if (norm.createdBy && norm.createdBy.slug === member.slug) {
    return true;
  }
  const authorKey = norm.createdByName.trim().toLowerCase();
  return (
    authorKey !== "" &&
    (authorKey === member.name.trim().toLowerCase() ||
      authorKey === member.slug.toLowerCase())
  );
}

export function normsForMember(
  norms: readonly TeamNorm[],
  member: Pick<TeamMember, "id" | "slug" | "name">,
): TeamNorm[] {
  return norms
    .filter((norm) => normMatchesMember(norm, member))
    .sort((a, b) => a.number - b.number || a.part - b.part);
}

export function statusBadgeVariant(status: TeamStatus): BadgeVariant {
  switch (status) {
    case "im Dienst":
      return "valid";
    case "in der Kantine":
      return "accent";
    case "vom Fließband gefallen":
      return "draft";
    case "verschollen in der Höhle":
      return "withdrawn";
  }
}
