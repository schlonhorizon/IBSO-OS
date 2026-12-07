import {
  formatPersonnelNumber,
  TEAM_STATUSES,
  type TeamMember,
  type TeamStatus,
  type UpdateProfileDetailsOutput,
} from "@ibso/shared";
import { asc, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { profileDetails } from "./schema.ts";

export class TeamError extends Error {
  readonly status: 400 | 404;
  readonly code: string;

  constructor(status: 400 | 404, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type ProfileRow = typeof profiles.$inferSelect;
type DetailsRow = typeof profileDetails.$inferSelect;

function normalizeStatus(raw: string): TeamStatus {
  if ((TEAM_STATUSES as readonly string[]).includes(raw)) {
    return raw as TeamStatus;
  }
  return "im Dienst";
}

function normalizeClearanceLevel(raw: number): number {
  if (Number.isInteger(raw) && raw >= 1 && raw <= 5) {
    return raw;
  }
  return 1;
}

function toTeamMember(profile: ProfileRow, details: DetailsRow): TeamMember {
  return {
    id: profile.id,
    slug: profile.slug,
    name: profile.name,
    photo: profile.photo,
    isAdmin: profile.isAdmin,
    isFun: profile.isFun,
    personnelNumber: details.personnelNumber,
    title: details.title,
    specialty: details.specialty,
    favoritePart: details.favoritePart,
    motto: details.motto,
    bio: details.bio,
    payGrade: details.payGrade,
    clearanceLevel: normalizeClearanceLevel(details.clearanceLevel),
    favoriteResource: details.favoriteResource,
    status: normalizeStatus(details.status),
    updatedAt: details.updatedAt,
  };
}

function buildDefaultDetailsValues(profile: ProfileRow) {
  return {
    profileId: profile.id,
    personnelNumber: formatPersonnelNumber(profile.id),
    title: profile.isFun ? "Spaßmitarbeiter" : "",
    motto: profile.isFun ? "Ich bleibe cool." : "",
  };
}

export function ensureProfileDetails(db: AppDatabase): void {
  const allProfiles = db
    .select()
    .from(profiles)
    .orderBy(asc(profiles.id))
    .all();

  if (allProfiles.length === 0) {
    return;
  }

  db.insert(profileDetails)
    .values(allProfiles.map(buildDefaultDetailsValues))
    .onConflictDoNothing({ target: profileDetails.profileId })
    .run();
}

function ensureDetailsForProfile(
  db: AppDatabase,
  profile: ProfileRow,
): DetailsRow {
  db.insert(profileDetails)
    .values(buildDefaultDetailsValues(profile))
    .onConflictDoNothing({ target: profileDetails.profileId })
    .run();

  const details = db
    .select()
    .from(profileDetails)
    .where(eq(profileDetails.profileId, profile.id))
    .get();

  if (!details) {
    throw new TeamError(404, "profile_not_found", "Profil nicht gefunden.");
  }

  return details;
}

export function listTeamMembers(db: AppDatabase): TeamMember[] {
  ensureProfileDetails(db);

  const rows = db
    .select({
      profile: profiles,
      details: profileDetails,
    })
    .from(profiles)
    .innerJoin(profileDetails, eq(profiles.id, profileDetails.profileId))
    .orderBy(asc(profiles.isFun), asc(profiles.id))
    .all();

  return rows.map(({ profile, details }) => toTeamMember(profile, details));
}

export function getTeamMemberBySlug(db: AppDatabase, slug: string): TeamMember {
  const profile = db
    .select()
    .from(profiles)
    .where(eq(profiles.slug, slug))
    .get();

  if (!profile) {
    throw new TeamError(404, "profile_not_found", "Profil nicht gefunden.");
  }

  const details = ensureDetailsForProfile(db, profile);
  return toTeamMember(profile, details);
}

export function updateTeamMemberBySlug(
  db: AppDatabase,
  slug: string,
  input: UpdateProfileDetailsOutput,
): { previous: TeamMember; updated: TeamMember } {
  const profile = db
    .select()
    .from(profiles)
    .where(eq(profiles.slug, slug))
    .get();

  if (!profile) {
    throw new TeamError(404, "profile_not_found", "Profil nicht gefunden.");
  }

  const existingDetails = ensureDetailsForProfile(db, profile);
  const previous = toTeamMember(profile, existingDetails);

  const updatedDetails = db
    .update(profileDetails)
    .set({
      title: input.title,
      specialty: input.specialty,
      favoritePart: input.favoritePart,
      motto: input.motto,
      bio: input.bio,
      payGrade: input.payGrade,
      clearanceLevel: input.clearanceLevel,
      favoriteResource: input.favoriteResource,
      status: input.status,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(profileDetails.profileId, profile.id))
    .returning()
    .get();

  return {
    previous,
    updated: toTeamMember(profile, updatedDetails),
  };
}

export function resolveEventActorId(
  db: AppDatabase,
  candidates: Array<number | null | undefined>,
): number | null {
  for (const candidate of candidates) {
    if (typeof candidate !== "number" || !Number.isInteger(candidate)) {
      continue;
    }
    const existing = db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.id, candidate))
      .get();
    if (existing) {
      return existing.id;
    }
  }
  return null;
}
