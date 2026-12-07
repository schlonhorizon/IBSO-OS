import {
  type AuthorProfile,
  type Group,
  groupLabel,
  groupOf,
  type Norm,
  type Series,
} from "@ibso/shared";

export function formatDateDe(iso: string | null | undefined): string {
  if (!iso) {
    return "–";
  }
  const normalized = iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return "–";
  }
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function groupTitleOf(groups: readonly Group[], code: number): string {
  return groups.find((item) => item.code === code)?.title ?? "";
}

export function groupFullLabel(groups: readonly Group[], code: number): string {
  const title = groupTitleOf(groups, code);
  return title ? `${groupLabel(code)} - ${title}` : groupLabel(code);
}

export function suggestSeriesCode(
  seriesList: readonly Series[],
  groupCode: number | null,
): string {
  const taken = new Set(seriesList.map((item) => item.code));
  if (groupCode !== null) {
    for (let code = groupCode; code < groupCode + 1000; code += 100) {
      if (!taken.has(code)) {
        return String(code);
      }
    }
    return "";
  }
  for (let code = 1000; code <= 9000; code += 1000) {
    if (!seriesList.some((item) => groupOf(item.code) === code)) {
      return String(code);
    }
  }
  return "";
}

export function formatAuthorName(
  profile: AuthorProfile | null,
  fallbackName: string,
): string {
  if (profile) {
    return profile.name;
  }
  const trimmed = fallbackName.trim();
  return trimmed || "unbekannt";
}

export function normCreatorDisplay(norm: Norm): string {
  if (norm.createdBy) {
    return norm.createdBy.name;
  }
  return norm.createdByName.trim();
}

export function parseTags(tags: string): string[] {
  return tags
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function resolveDefaultAuthorId(
  currentProfileId: number | null | undefined,
  rememberedAuthorId: number | null,
  authors: readonly AuthorProfile[],
): number | null {
  if (
    currentProfileId &&
    authors.some((author) => author.id === currentProfileId)
  ) {
    return currentProfileId;
  }
  if (
    rememberedAuthorId &&
    authors.some((author) => author.id === rememberedAuthorId)
  ) {
    return rememberedAuthorId;
  }
  return null;
}
