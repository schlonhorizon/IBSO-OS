import type { AppType } from "@ibso/server";
import {
  type TeamMember,
  type TeamStatus,
  teamMemberSchema,
  type UpdateProfileDetailsInput,
} from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { hc } from "hono/client";
import type { BadgeVariant } from "../../ui";

const api = hc<AppType>("/");

export interface TeamNorm {
  id: number;
  number: number;
  part: number;
  ibsoId: string;
  seriesCode: number;
  title: string;
  blueprintName: string;
  createdById: number | null;
  createdByName: string;
  createdBy?: {
    id: number;
    slug: string;
    name: string;
  } | null;
}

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

function isTeamNorm(value: unknown): value is TeamNorm {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "number" &&
    typeof candidate.number === "number" &&
    typeof candidate.part === "number" &&
    typeof candidate.ibsoId === "string" &&
    typeof candidate.seriesCode === "number" &&
    typeof candidate.title === "string" &&
    typeof candidate.blueprintName === "string" &&
    (candidate.createdById === null ||
      typeof candidate.createdById === "number") &&
    typeof candidate.createdByName === "string"
  );
}

/**
 * Lädt Normen über die Normen-API (/api/normen/norms).
 * Solange #5 nicht eingehängt ist (404), wird eine leere Liste zurückgegeben.
 * Andere HTTP- oder Netzwerkfehler werden weitergeleitet.
 */
export async function fetchTeamNorms(): Promise<TeamNorm[]> {
  const response = await fetch("/api/normen/norms");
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
  return payload.filter(isTeamNorm);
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
