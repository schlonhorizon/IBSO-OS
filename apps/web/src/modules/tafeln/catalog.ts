import type {
  TafelDataSnapshot,
  TafelNorm,
  TafelProfile,
  TafelSeries,
} from "@ibso/shared";

export type TafelFormat = "s" | "m" | "l";

export type TafelSlotKey =
  | "left-s"
  | "left-l"
  | "left-m"
  | "right-s"
  | "right-l"
  | "right-m";

export type TafelId =
  | "lkw"
  | "drink"
  | "fresh"
  | "emptygroup"
  | "mdm"
  | "gin"
  | "beton"
  | "zukunft"
  | "effizient"
  | "frei"
  | "steel"
  | "arbeit"
  | "spaghetti"
  | "meldung"
  | "stempel"
  | "ueberstunden";

export type TafelTone =
  | "green"
  | "yellow"
  | "neon"
  | "paper"
  | "orange"
  | "pink"
  | "blue"
  | "gradient"
  | "sky"
  | "accent"
  | "stripes"
  | "dots"
  | "blueprint"
  | "alert"
  | "stamp"
  | "dusk";

export const ALL_TAFEL_IDS: readonly TafelId[] = [
  "lkw",
  "drink",
  "fresh",
  "emptygroup",
  "mdm",
  "gin",
  "beton",
  "zukunft",
  "effizient",
  "frei",
  "steel",
  "arbeit",
  "spaghetti",
  "meldung",
  "stempel",
  "ueberstunden",
] as const;

export const ROTATION_PERIOD_MS = 12_000;

export const SLOT_KEYS: readonly TafelSlotKey[] = [
  "left-s",
  "left-l",
  "left-m",
  "right-s",
  "right-l",
  "right-m",
] as const;

export const SLOT_OFFSETS_MS: Record<TafelSlotKey, number> = {
  "left-s": 0,
  "right-s": 2_000,
  "left-l": 4_000,
  "right-l": 6_000,
  "left-m": 8_000,
  "right-m": 10_000,
};

export const SLOT_INITIAL_BAR_CLASS: Record<TafelSlotKey, string> = {
  "left-s": "tafel__bar--12s",
  "right-s": "tafel__bar--14s",
  "left-l": "tafel__bar--16s",
  "right-l": "tafel__bar--18s",
  "left-m": "tafel__bar--20s",
  "right-m": "tafel__bar--22s",
};

export const SLOT_GLARE_CLASS: Record<TafelSlotKey, string> = {
  "left-s": "tafel__glare--0",
  "right-s": "tafel__glare--1",
  "left-l": "tafel__glare--2",
  "right-l": "tafel__glare--3",
  "left-m": "tafel__glare--4",
  "right-m": "tafel__glare--5",
};

export const SLOT_FORMAT: Record<TafelSlotKey, TafelFormat> = {
  "left-s": "s",
  "left-l": "l",
  "left-m": "m",
  "right-s": "s",
  "right-l": "l",
  "right-m": "m",
};

export const SLOT_PARTNER: Record<TafelSlotKey, TafelSlotKey> = {
  "left-s": "right-s",
  "right-s": "left-s",
  "left-l": "right-l",
  "right-l": "left-l",
  "left-m": "right-m",
  "right-m": "left-m",
};

export interface EmployeeOfMonth {
  name: string;
  count: number;
  slug: string | null;
  photo: string | null;
  href: string;
}

export interface SeriesFreeInfo {
  code: number;
  free: number;
}

export type TafelEntry =
  | { id: "lkw"; format: "s"; tone: "green"; isData: false }
  | { id: "drink"; format: "s"; tone: "yellow"; isData: false }
  | {
      id: "fresh";
      format: "s";
      tone: "neon";
      isData: true;
      ibsoId: string;
      title: string;
      copyText: string;
    }
  | {
      id: "emptygroup";
      format: "s";
      tone: "paper";
      isData: true;
      groupCode: number;
      groupLabel: string;
      href: string;
    }
  | {
      id: "mdm";
      format: "m";
      tone: "orange";
      isData: true;
      employee: EmployeeOfMonth;
    }
  | { id: "gin"; format: "m"; tone: "pink"; isData: false }
  | { id: "beton"; format: "m"; tone: "blue"; isData: false }
  | { id: "zukunft"; format: "m"; tone: "gradient"; isData: false }
  | { id: "effizient"; format: "m"; tone: "sky"; isData: false }
  | {
      id: "frei";
      format: "m";
      tone: "accent";
      isData: true;
      seriesCode: number;
      freeCount: number;
      href: string;
    }
  | { id: "steel"; format: "l"; tone: "stripes"; isData: false }
  | { id: "arbeit"; format: "l"; tone: "dots"; isData: false }
  | {
      id: "spaghetti";
      format: "l";
      tone: "blueprint";
      isData: false;
      href: string;
    }
  | { id: "meldung"; format: "l"; tone: "alert"; isData: false }
  | { id: "stempel"; format: "l"; tone: "stamp"; isData: false; href: string }
  | { id: "ueberstunden"; format: "l"; tone: "dusk"; isData: false };

export interface LaufbandItem {
  id: TafelId;
  tone: TafelTone;
  kicker?: string;
  text: string;
  avatar?: string | null;
  href?: string;
  copyText?: string;
  title?: string;
}

export function groupOf(code: number): number {
  return Math.floor(code / 1000) * 1000;
}

export function latestNorm(norms: readonly TafelNorm[]): TafelNorm | null {
  let latest: TafelNorm | null = null;
  for (const norm of norms) {
    if (!latest || norm.id > latest.id) {
      latest = norm;
    }
  }
  return latest;
}

function resolveProfile(
  profiles: readonly TafelProfile[],
  norm: TafelNorm,
): { name: string; slug: string | null; photo: string | null } | null {
  const byId =
    norm.createdById !== null
      ? profiles.find((p) => p.id === norm.createdById)
      : undefined;
  const embedded = norm.createdBy;
  const rawName = (embedded?.name || norm.createdByName || "").trim();
  const lookupKey = (embedded?.slug || rawName).toLowerCase();

  const matched =
    byId ??
    (lookupKey
      ? profiles.find(
          (p) =>
            p.slug.toLowerCase() === lookupKey ||
            p.name.toLowerCase() === lookupKey,
        )
      : undefined);

  if (matched) {
    const photo = matched.photo.trim() || `/team/${matched.slug}.jpg`;
    return { name: matched.name, slug: matched.slug, photo };
  }

  if (embedded) {
    const photo = embedded.photo.trim() || `/team/${embedded.slug}.jpg`;
    return { name: embedded.name, slug: embedded.slug, photo };
  }

  if (rawName) {
    return { name: rawName, slug: null, photo: null };
  }

  return null;
}

export function employeeOfMonth(
  norms: readonly TafelNorm[],
  profiles: readonly TafelProfile[],
  now: Date = new Date(),
): EmployeeOfMonth | null {
  const monthPrefix = now.toISOString().slice(0, 7);
  const tally = new Map<
    string,
    { name: string; slug: string | null; photo: string | null; count: number }
  >();

  for (const norm of norms) {
    if (!norm.createdAt.startsWith(monthPrefix)) {
      continue;
    }
    const resolved = resolveProfile(profiles, norm);
    if (!resolved) {
      continue;
    }
    const key = (resolved.slug ?? resolved.name).toLowerCase();
    const existing = tally.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      tally.set(key, { ...resolved, count: 1 });
    }
  }

  let best: {
    name: string;
    slug: string | null;
    photo: string | null;
    count: number;
  } | null = null;
  for (const entry of tally.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }

  if (!best) {
    return null;
  }

  return {
    name: best.name,
    count: best.count,
    slug: best.slug,
    photo: best.photo,
    href: best.slug
      ? `/profil/${best.slug}`
      : `/verzeichnis?autor=${encodeURIComponent(best.name)}`,
  };
}

export function seriesWithFreeNumbers(
  series: readonly TafelSeries[],
  norms: readonly TafelNorm[],
): SeriesFreeInfo[] {
  const result: SeriesFreeInfo[] = [];
  for (const item of series) {
    const used = new Set<number>();
    for (const norm of norms) {
      if (norm.number > item.code && norm.number < item.code + 100) {
        used.add(norm.number);
      }
    }
    const free = 99 - used.size;
    if (free > 0) {
      result.push({ code: item.code, free });
    }
  }
  return result;
}

export function emptyGroup(series: readonly TafelSeries[]): number | null {
  if (series.length === 0) {
    return null;
  }
  const used = new Set(series.map((s) => groupOf(s.code)));
  for (let group = 1000; group <= 9000; group += 1000) {
    if (!used.has(group)) {
      return group;
    }
  }
  return null;
}

export interface BuildCatalogOptions {
  now?: Date;
  pickSeriesIndex?: (length: number) => number;
}

export function buildTafelnByFormat(
  data: TafelDataSnapshot,
  options: BuildCatalogOptions = {},
): Record<TafelFormat, TafelEntry[]> {
  const s: TafelEntry[] = [
    { id: "lkw", format: "s", tone: "green", isData: false },
    { id: "drink", format: "s", tone: "yellow", isData: false },
  ];

  const freshNorm = latestNorm(data.norms);
  if (freshNorm) {
    s.push({
      id: "fresh",
      format: "s",
      tone: "neon",
      isData: true,
      ibsoId: freshNorm.ibsoId,
      title: freshNorm.title,
      copyText: freshNorm.blueprintName || freshNorm.ibsoId,
    });
  }

  const freeGroup = emptyGroup(data.series);
  if (freeGroup !== null) {
    s.push({
      id: "emptygroup",
      format: "s",
      tone: "paper",
      isData: true,
      groupCode: freeGroup,
      groupLabel: `IBSO ${String(freeGroup).slice(0, 1)}XXX`,
      href: "/",
    });
  }

  const m: TafelEntry[] = [];
  const topEmployee = employeeOfMonth(data.norms, data.profiles, options.now);
  if (topEmployee) {
    m.push({
      id: "mdm",
      format: "m",
      tone: "orange",
      isData: true,
      employee: topEmployee,
    });
  }

  m.push(
    { id: "gin", format: "m", tone: "pink", isData: false },
    { id: "beton", format: "m", tone: "blue", isData: false },
    { id: "zukunft", format: "m", tone: "gradient", isData: false },
    { id: "effizient", format: "m", tone: "sky", isData: false },
  );

  const freeList = seriesWithFreeNumbers(data.series, data.norms);
  if (freeList.length > 0) {
    const rawIdx = options.pickSeriesIndex
      ? options.pickSeriesIndex(freeList.length)
      : Math.floor(Math.random() * freeList.length);
    const chosen = freeList[Math.abs(rawIdx) % freeList.length];
    if (chosen) {
      m.push({
        id: "frei",
        format: "m",
        tone: "accent",
        isData: true,
        seriesCode: chosen.code,
        freeCount: chosen.free,
        href: `/neu?reihe=${chosen.code}`,
      });
    }
  }

  const l: TafelEntry[] = [
    { id: "steel", format: "l", tone: "stripes", isData: false },
    { id: "arbeit", format: "l", tone: "dots", isData: false },
    {
      id: "spaghetti",
      format: "l",
      tone: "blueprint",
      isData: false,
      href: "/verzeichnis",
    },
    { id: "meldung", format: "l", tone: "alert", isData: false },
    { id: "stempel", format: "l", tone: "stamp", isData: false, href: "/neu" },
    { id: "ueberstunden", format: "l", tone: "dusk", isData: false },
  ];

  return { s, m, l };
}

export function selectTafelForSlot(
  list: readonly TafelEntry[],
  step: number,
  partnerId: TafelId | null,
): TafelEntry | null {
  if (list.length === 0) {
    return null;
  }
  let index = ((step % list.length) + list.length) % list.length;
  if (list.length > 1 && partnerId !== null && list[index]?.id === partnerId) {
    index = (index + 1) % list.length;
  }
  return list[index] ?? null;
}

export function toLaufbandItem(entry: TafelEntry): LaufbandItem {
  switch (entry.id) {
    case "lkw":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Für mehr LKWs! Gegen die LKW-Hater!",
      };
    case "drink":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Don't drink and drive!",
      };
    case "fresh":
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: "Frisch genormt",
        text: `${entry.ibsoId} · ${entry.title} → kopieren`,
        copyText: entry.copyText,
        title: "Bauplanname kopieren",
      };
    case "emptygroup":
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: entry.groupLabel,
        text: "Diese Fläche ist frei. Wie eure Hauptgruppe.",
        href: entry.href,
      };
    case "mdm":
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: "Mitarbeiter des Monats",
        text: `${entry.employee.name} · ${entry.employee.count} ${entry.employee.count === 1 ? "Norm" : "Normen"}`,
        avatar: entry.employee.photo,
        href: entry.employee.href,
      };
    case "gin":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Probier den neuen Gin Tonic mit Eis! Nur bei der FixBrauerei.",
      };
    case "beton":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Beton gefällig? Bald als IBSO-Norm.",
      };
    case "zukunft":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Für eine bessere Zukunft. Ob ihr wollt oder nicht.",
      };
    case "effizient":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Warum effizient sein, wenn IBSO noch effizienter sein kann?",
      };
    case "frei":
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: `Reihe ${entry.seriesCode}`,
        text:
          entry.freeCount === 1
            ? "1 Nummer frei. Letzte Chance."
            : `${entry.freeCount} Nummern frei. Solange der Vorrat reicht.`,
        href: entry.href,
      };
    case "steel":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Für stahlharte Typen: IBSO Steel",
      };
    case "arbeit":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Deine Arbeit. Unser Erfolg. IBSO.",
      };
    case "spaghetti":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Förderband-Spaghetti? Nicht mit uns. → Verzeichnis",
        href: entry.href,
      };
    case "meldung":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Abweichungen von der Norm werden gemeldet.",
      };
    case "stempel":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Heute schon genormt? + Neue Norm",
        href: entry.href,
      };
    case "ueberstunden":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Überstunden sind eine Investition in deine Zukunft. Vor allem in unsere.",
      };
  }
}

export function buildLaufbandItems(
  catalog: Record<TafelFormat, TafelEntry[]>,
): LaufbandItem[] {
  const all = [...catalog.s, ...catalog.m, ...catalog.l];
  const live = all.filter((entry) => entry.isData);
  const rest = all.filter((entry) => !entry.isData);
  return [...live, ...rest].map(toLaufbandItem);
}

export function pickEinblendungEntry(
  catalog: Record<TafelFormat, TafelEntry[]>,
  pickIndex: (length: number) => number = (length) =>
    Math.floor(Math.random() * length),
): TafelEntry | null {
  const mdm = catalog.m.find((entry) => entry.id === "mdm");
  if (mdm) {
    return mdm;
  }
  const pool = catalog.l;
  if (pool.length === 0) {
    return null;
  }
  return pool[Math.abs(pickIndex(pool.length)) % pool.length] ?? null;
}
