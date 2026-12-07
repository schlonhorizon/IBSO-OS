const COLLAPSED_GROUPS_KEY = "ibso.normen.collapsedGroups";
const COLLAPSED_SERIES_KEY = "ibso.normen.collapsedSeries";
const REMEMBERED_AUTHOR_KEY = "ibso.normen.authorId";

function readNumberSet(key: string): Set<number> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return new Set();
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(
      parsed.filter(
        (value): value is number =>
          typeof value === "number" && Number.isInteger(value),
      ),
    );
  } catch {
    return new Set();
  }
}

function writeNumberSet(key: string, values: ReadonlySet<number>): void {
  try {
    const sorted = Array.from(values).sort((a, b) => a - b);
    window.localStorage.setItem(key, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota or SSR environments
  }
}

export function readCollapsedGroups(): Set<number> {
  return readNumberSet(COLLAPSED_GROUPS_KEY);
}

export function writeCollapsedGroups(values: ReadonlySet<number>): void {
  writeNumberSet(COLLAPSED_GROUPS_KEY, values);
}

export function readCollapsedSeries(): Set<number> {
  return readNumberSet(COLLAPSED_SERIES_KEY);
}

export function writeCollapsedSeries(values: ReadonlySet<number>): void {
  writeNumberSet(COLLAPSED_SERIES_KEY, values);
}

export function readRememberedAuthorId(): number | null {
  try {
    const raw = window.localStorage.getItem(REMEMBERED_AUTHOR_KEY);
    if (!raw) {
      return null;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function writeRememberedAuthorId(profileId: number | null): void {
  try {
    if (profileId === null) {
      window.localStorage.removeItem(REMEMBERED_AUTHOR_KEY);
    } else {
      window.localStorage.setItem(REMEMBERED_AUTHOR_KEY, String(profileId));
    }
  } catch {
    // Ignore storage errors
  }
}
