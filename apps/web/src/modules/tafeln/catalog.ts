import type {
  ContributedInfoTafel,
  ContributedRankingRow,
  ContributedTafel,
  TafelCustomColor,
  TafelDataSnapshot,
  TafelDesign,
  TafelFormat,
  TafelNorm,
  TafelProfile,
  TafelSeries,
  TafelTone,
} from "@ibso/shared";

export type { TafelFormat, TafelTone };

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
  | "ueberstunden"
  | "wochenende"
  | "flxwdns"
  | "strom99"
  | "hohoho"
  | "fuerdich"
  | "supervisor"
  | "aufzug"
  | "normiert"
  | "weihnacht"
  | "kekse"
  | "gruender"
  | "galaxie"
  | "muenzhandel";

/** Töne der festen Gag-Tafeln aus Teil 3 (Beiträge anderer Module nutzen weiter `TafelTone`). */
export type TafelGagTone =
  | "normiert"
  | "weihnacht"
  | "kekse"
  | "gruender"
  | "galaxie"
  | "muenzhandel";

export type TafelEntryTone = TafelTone | TafelGagTone;

export type TafelEntryId = TafelId | `contrib:${string}`;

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
  "wochenende",
  "flxwdns",
  "strom99",
  "hohoho",
  "fuerdich",
  "supervisor",
  "aufzug",
  "normiert",
  "weihnacht",
  "kekse",
  "gruender",
  "galaxie",
  "muenzhandel",
] as const;

/**
 * Wortlaut der Gag-Tafeln aus Teil 3 (#190), Zeichen für Zeichen von Leon vorgegeben.
 * Nichts korrigieren: auch scheinbare Tippfehler gehören zum Gag.
 */
export const GAG_TEXTS = {
  normiert: {
    kicker: "NORMPRÜFUNG",
    text: "Bei genormten Gebäuden sagen wir:",
    headline: "„Das voll okay!“",
  },
  weihnacht: {
    kicker: "WEIHNACHTSANGELEGENHEITEN",
    text: "Für alle weihnachtlichen Angelegenheiten wende dich bitten",
    headline: "Grill Grell Groll",
    akas: [
      "aka Shmaden Shmugi",
      "aka John Mosin",
      "aka Madlynn",
      "aka oder so",
      "aka Ooobeeermaaat Gyeeelll",
    ],
  },
  kekse: {
    kicker: "KEKSVERLUST",
    headline: "Lost some cookies,",
    text: "no worries I've lost10",
  },
  gruender: {
    kicker: "EHRENTAFEL",
    text: "Ehre gebührt dem Gründungsmitglied",
    headline: "Schlononius Lostius Grillus",
    sub: "dem 14.",
    fine: "fr fr no cap dem Wahnsinnigen fr und Kannibalen fr no cap fr dem 3.",
  },
  galaxie: {
    kicker: "LAGEBERICHT GALAXIE",
    headline: "Die ganze Galaxie steht hinter der IBSO",
    sub: "außer „die gRüNen“",
  },
  muenzhandel: {
    kicker: "IBSO COINS",
    headline: "Komm in die Gruppe und trade deine IBSO Coins",
    stamp: "Coming soon",
  },
} as const;

/** Zusammenhängender Text einer Gag-Tafel: Zeilen durch Leerzeichen getrennt (Screenreader, Laufband). */
export function gagTafelParts(id: TafelGagTone): string[] {
  switch (id) {
    case "normiert": {
      const t = GAG_TEXTS.normiert;
      return [t.kicker, t.text, t.headline];
    }
    case "weihnacht": {
      const t = GAG_TEXTS.weihnacht;
      return [t.kicker, t.text, t.headline, ...t.akas];
    }
    case "kekse": {
      const t = GAG_TEXTS.kekse;
      return [t.kicker, t.headline, t.text];
    }
    case "gruender": {
      const t = GAG_TEXTS.gruender;
      return [t.kicker, t.text, t.headline, t.sub, t.fine];
    }
    case "galaxie": {
      const t = GAG_TEXTS.galaxie;
      return [t.kicker, t.headline, t.sub];
    }
    case "muenzhandel": {
      const t = GAG_TEXTS.muenzhandel;
      return [t.kicker, t.headline, t.stamp];
    }
  }
}

export function gagTafelText(id: TafelGagTone): string {
  return gagTafelParts(id).join(" ");
}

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
  slug: string;
  photo: string;
  href?: string;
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
      href?: string;
    }
  | { id: "steel"; format: "l"; tone: "stripes"; isData: false }
  | { id: "arbeit"; format: "l"; tone: "dots"; isData: false }
  | {
      id: "spaghetti";
      format: "l";
      tone: "blueprint";
      isData: false;
      href?: string;
    }
  | { id: "meldung"; format: "l"; tone: "alert"; isData: false }
  | { id: "stempel"; format: "l"; tone: "stamp"; isData: false; href?: string }
  | { id: "ueberstunden"; format: "l"; tone: "dusk"; isData: false }
  | { id: "wochenende"; format: "m"; tone: "belt"; isData: false }
  | { id: "flxwdns"; format: "s"; tone: "form"; isData: false }
  | { id: "strom99"; format: "m"; tone: "warn"; isData: false }
  | { id: "hohoho"; format: "l"; tone: "snow"; isData: false }
  | { id: "fuerdich"; format: "m"; tone: "sunny"; isData: false }
  | { id: "supervisor"; format: "l"; tone: "notice"; isData: false }
  | { id: "aufzug"; format: "l"; tone: "forbid"; isData: false }
  | { id: "normiert"; format: "m"; tone: "normiert"; isData: false }
  | { id: "weihnacht"; format: "l"; tone: "weihnacht"; isData: false }
  | { id: "kekse"; format: "m"; tone: "kekse"; isData: false }
  | { id: "gruender"; format: "l"; tone: "gruender"; isData: false }
  | { id: "galaxie"; format: "m"; tone: "galaxie"; isData: false }
  | { id: "muenzhandel"; format: "m"; tone: "muenzhandel"; isData: false }
  | {
      id: `contrib:${string}`;
      kind: "custom";
      format: TafelFormat;
      tone: TafelTone;
      isData: true;
      text: string;
      buyerName: string;
      buyerSlug?: string;
      design: TafelDesign;
      expiresAt: string;
      href?: string;
    }
  | {
      id: `contrib:${string}`;
      kind: "ranking";
      format: TafelFormat;
      tone: TafelTone;
      isData: true;
      kicker: string;
      title: string;
      rows: readonly ContributedRankingRow[];
      href?: string;
    }
  | {
      id: `contrib:${string}`;
      kind: "info";
      format: TafelFormat;
      tone: TafelTone;
      isData: true;
      sourceId: string;
      kicker?: string;
      title: string;
      text?: string;
      value?: string;
      avatar?: string;
      href?: string;
      expiresAt?: string;
    };

export interface LaufbandItem {
  id: TafelEntryId;
  tone: TafelEntryTone;
  kicker?: string;
  text: string;
  avatar?: string | null;
  href?: string;
  copyText?: string;
  title?: string;
}

export function customColorToTone(color: TafelCustomColor): TafelTone {
  return color === "blue" ? "accent" : color;
}

/** Info-Tafeln brauchen einen Titel und verschwinden nach `expiresAt`. */
export function isInfoActive(
  info: Pick<ContributedInfoTafel, "title" | "expiresAt">,
  nowMs: number,
): boolean {
  if (info.title.trim().length === 0) {
    return false;
  }
  if (info.expiresAt === undefined) {
    return true;
  }
  const expiresMs = Date.parse(info.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

/** Ablaufzeit in ms für Beiträge, die ablaufen können (custom, info mit expiresAt). */
export function tafelEntryExpiresMs(entry: TafelEntry): number | null {
  if (!("kind" in entry)) {
    return null;
  }
  if (entry.kind === "custom" || entry.kind === "info") {
    if (entry.expiresAt === undefined) {
      return null;
    }
    const ms = Date.parse(entry.expiresAt);
    return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
  }
  return null;
}

/** Gekaufte Tafeln und Ranglisten haben in der Rotation Vorrang vor Info-Tafeln. */
export function isPriorityContribution(entry: TafelEntry): boolean {
  return "kind" in entry && entry.kind !== "info";
}

export function isContributionActive(
  contribution: ContributedTafel,
  nowMs: number,
): boolean {
  if (contribution.kind === "custom") {
    const expiresMs = Date.parse(contribution.expiresAt);
    return (
      contribution.text.trim().length > 0 &&
      contribution.buyerName.trim().length > 0 &&
      Number.isFinite(expiresMs) &&
      expiresMs > nowMs
    );
  }
  if (contribution.kind === "info") {
    return isInfoActive(contribution, nowMs);
  }
  return (
    contribution.rows.length > 0 &&
    contribution.rows.some((row) => row.name.trim().length > 0)
  );
}

export function groupOf(code: number): number {
  return Math.floor(code / 1000) * 1000;
}

export const DEFAULT_AVAILABLE_ROUTES: ReadonlySet<string> = new Set([
  "/",
  "/ui",
]);

function normalizeRoutePath(path: string): string {
  const clean = path.split("?")[0]?.trim() ?? "";
  if (!clean || clean === "/") {
    return "/";
  }
  return clean.startsWith("/") ? clean : `/${clean}`;
}

export function isRouteAvailable(
  targetPath: string,
  availableRoutes: ReadonlySet<string>,
): boolean {
  const pathname = normalizeRoutePath(targetPath);
  if (availableRoutes.has(pathname)) {
    return true;
  }
  const targetSegments = pathname.split("/").filter(Boolean);
  for (const pattern of availableRoutes) {
    if (!pattern.includes(":")) {
      continue;
    }
    const patternSegments = normalizeRoutePath(pattern)
      .split("/")
      .filter(Boolean);
    if (patternSegments.length !== targetSegments.length) {
      continue;
    }
    const matches = patternSegments.every(
      (segment, idx) =>
        segment.startsWith(":") || segment === targetSegments[idx],
    );
    if (matches) {
      return true;
    }
  }
  return false;
}

export function latestNorm(
  norms: readonly TafelNorm[] | null,
): TafelNorm | null {
  if (!norms) {
    return null;
  }
  let latest: TafelNorm | null = null;
  for (const norm of norms) {
    if (!norm.ibsoId.trim() || !norm.title.trim()) {
      continue;
    }
    if (!latest || norm.id > latest.id) {
      latest = norm;
    }
  }
  return latest;
}

function resolveProfileWithPhoto(
  profiles: readonly TafelProfile[],
  norm: TafelNorm,
): { name: string; slug: string; photo: string } | null {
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

  if (!matched) {
    return null;
  }

  const name = matched.name.trim();
  const slug = matched.slug.trim();
  const photo = matched.photo.trim();
  if (!name || !slug || !photo) {
    return null;
  }

  return { name, slug, photo };
}

export function employeeOfMonth(
  norms: readonly TafelNorm[] | null,
  profiles: readonly TafelProfile[] | null,
  now: Date = new Date(),
): EmployeeOfMonth | null {
  if (!norms || !profiles || norms.length === 0 || profiles.length === 0) {
    return null;
  }

  const monthPrefix = now.toISOString().slice(0, 7);
  const tally = new Map<
    string,
    { name: string; slug: string; photo: string; count: number }
  >();

  for (const norm of norms) {
    if (!norm.createdAt.startsWith(monthPrefix)) {
      continue;
    }
    const resolved = resolveProfileWithPhoto(profiles, norm);
    if (!resolved) {
      continue;
    }
    const key = resolved.slug.toLowerCase();
    const existing = tally.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      tally.set(key, { ...resolved, count: 1 });
    }
  }

  let best: {
    name: string;
    slug: string;
    photo: string;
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
    href: `/profil/${best.slug}`,
  };
}

export function seriesWithFreeNumbers(
  series: readonly TafelSeries[] | null,
  norms: readonly TafelNorm[] | null,
): SeriesFreeInfo[] {
  if (!series || !norms) {
    return [];
  }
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

export function emptyGroup(
  series: readonly TafelSeries[] | null,
): number | null {
  if (!series || series.length === 0) {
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
  availableRoutes?: ReadonlySet<string>;
  contributions?: readonly ContributedTafel[];
}

export function buildTafelnByFormat(
  data: TafelDataSnapshot,
  options: BuildCatalogOptions = {},
): Record<TafelFormat, TafelEntry[]> {
  const availableRoutes = options.availableRoutes ?? DEFAULT_AVAILABLE_ROUTES;

  const s: TafelEntry[] = [
    { id: "lkw", format: "s", tone: "green", isData: false },
    { id: "drink", format: "s", tone: "yellow", isData: false },
    { id: "flxwdns", format: "s", tone: "form", isData: false },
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
    const profileHref =
      topEmployee.href && isRouteAvailable(topEmployee.href, availableRoutes)
        ? topEmployee.href
        : undefined;
    m.push({
      id: "mdm",
      format: "m",
      tone: "orange",
      isData: true,
      employee: { ...topEmployee, href: profileHref },
    });
  }

  m.push(
    { id: "gin", format: "m", tone: "pink", isData: false },
    { id: "beton", format: "m", tone: "blue", isData: false },
    { id: "zukunft", format: "m", tone: "gradient", isData: false },
    { id: "effizient", format: "m", tone: "sky", isData: false },
    { id: "wochenende", format: "m", tone: "belt", isData: false },
    { id: "strom99", format: "m", tone: "warn", isData: false },
    { id: "fuerdich", format: "m", tone: "sunny", isData: false },
    { id: "normiert", format: "m", tone: "normiert", isData: false },
    { id: "kekse", format: "m", tone: "kekse", isData: false },
    { id: "galaxie", format: "m", tone: "galaxie", isData: false },
    { id: "muenzhandel", format: "m", tone: "muenzhandel", isData: false },
  );

  const freeList = seriesWithFreeNumbers(data.series, data.norms);
  if (freeList.length > 0) {
    const rawIdx = options.pickSeriesIndex
      ? options.pickSeriesIndex(freeList.length)
      : Math.floor(Math.random() * freeList.length);
    const chosen = freeList[Math.abs(rawIdx) % freeList.length];
    if (chosen) {
      const neuHref = isRouteAvailable("/neu", availableRoutes)
        ? `/neu?reihe=${chosen.code}`
        : undefined;
      m.push({
        id: "frei",
        format: "m",
        tone: "accent",
        isData: true,
        seriesCode: chosen.code,
        freeCount: chosen.free,
        href: neuHref,
      });
    }
  }

  const verzeichnisHref = isRouteAvailable("/verzeichnis", availableRoutes)
    ? "/verzeichnis"
    : undefined;
  const neuHref = isRouteAvailable("/neu", availableRoutes)
    ? "/neu"
    : undefined;

  const l: TafelEntry[] = [
    { id: "steel", format: "l", tone: "stripes", isData: false },
    { id: "arbeit", format: "l", tone: "dots", isData: false },
    {
      id: "spaghetti",
      format: "l",
      tone: "blueprint",
      isData: false,
      href: verzeichnisHref,
    },
    { id: "meldung", format: "l", tone: "alert", isData: false },
    {
      id: "stempel",
      format: "l",
      tone: "stamp",
      isData: false,
      href: neuHref,
    },
    { id: "ueberstunden", format: "l", tone: "dusk", isData: false },
    { id: "hohoho", format: "l", tone: "snow", isData: false },
    { id: "supervisor", format: "l", tone: "notice", isData: false },
    { id: "aufzug", format: "l", tone: "forbid", isData: false },
    { id: "weihnacht", format: "l", tone: "weihnacht", isData: false },
    { id: "gruender", format: "l", tone: "gruender", isData: false },
  ];

  const byFormat: Record<TafelFormat, TafelEntry[]> = { s, m, l };

  if (options.contributions && options.contributions.length > 0) {
    const nowMs = (options.now ?? new Date()).getTime();
    const customByFormat: Record<TafelFormat, TafelEntry[]> = {
      s: [],
      m: [],
      l: [],
    };
    const rankingByFormat: Record<TafelFormat, TafelEntry[]> = {
      s: [],
      m: [],
      l: [],
    };
    const infoByFormat: Record<TafelFormat, TafelEntry[]> = {
      s: [],
      m: [],
      l: [],
    };
    const seenIds = new Set<string>();

    for (const item of options.contributions) {
      if (!isContributionActive(item, nowMs)) {
        continue;
      }
      const entryId: `contrib:${string}` = `contrib:${item.id}`;
      if (seenIds.has(entryId)) {
        continue;
      }
      seenIds.add(entryId);
      const href =
        item.href && isRouteAvailable(item.href, availableRoutes)
          ? item.href
          : undefined;

      if (item.kind === "custom") {
        customByFormat[item.format].push({
          id: entryId,
          kind: "custom",
          format: item.format,
          tone: customColorToTone(item.design.color),
          isData: true,
          text: item.text.trim(),
          buyerName: item.buyerName.trim(),
          buyerSlug: item.buyerSlug,
          design: item.design,
          expiresAt: item.expiresAt,
          href,
        });
      } else if (item.kind === "info") {
        infoByFormat[item.format].push({
          id: entryId,
          kind: "info",
          format: item.format,
          tone: item.tone,
          isData: true,
          sourceId: item.sourceId,
          kicker: item.kicker?.trim() || undefined,
          title: item.title.trim(),
          text: item.text?.trim() || undefined,
          value: item.value?.trim() || undefined,
          avatar: item.avatar?.trim() || undefined,
          href,
          expiresAt: item.expiresAt,
        });
      } else {
        rankingByFormat[item.format].push({
          id: entryId,
          kind: "ranking",
          format: item.format,
          tone: "neon",
          isData: true,
          kicker: item.kicker.trim() || "Rangliste",
          title: item.title.trim() || "Rangliste",
          rows: item.rows,
          href,
        });
      }
    }

    for (const format of ["s", "m", "l"] as const) {
      byFormat[format] = [
        ...customByFormat[format],
        ...rankingByFormat[format],
        ...infoByFormat[format],
        ...byFormat[format],
      ];
    }
  }

  return byFormat;
}

export const STATIC_FALLBACK_BY_FORMAT: Record<TafelFormat, TafelEntry> = {
  s: { id: "lkw", format: "s", tone: "green", isData: false },
  m: { id: "beton", format: "m", tone: "blue", isData: false },
  l: { id: "arbeit", format: "l", tone: "dots", isData: false },
};

export function hasTafelEntryData(
  entry: TafelEntry,
  nowMs: number = Date.now(),
): boolean {
  if (!entry.isData) {
    return true;
  }
  if ("kind" in entry) {
    if (entry.kind === "info") {
      return isInfoActive(entry, nowMs);
    }
    if (entry.kind === "custom") {
      const expiresMs = Date.parse(entry.expiresAt);
      return (
        entry.text.trim().length > 0 &&
        entry.buyerName.trim().length > 0 &&
        Number.isFinite(expiresMs) &&
        expiresMs > nowMs
      );
    }
    return (
      entry.rows.length > 0 &&
      entry.rows.some((row) => row.name.trim().length > 0)
    );
  }
  switch (entry.id) {
    case "fresh":
      return entry.ibsoId.trim().length > 0 && entry.title.trim().length > 0;
    case "emptygroup":
      return entry.groupCode > 0 && entry.groupLabel.trim().length > 0;
    case "mdm":
      return (
        entry.employee.name.trim().length > 0 &&
        entry.employee.slug.trim().length > 0 &&
        entry.employee.photo.trim().length > 0 &&
        entry.employee.count > 0
      );
    case "frei":
      return entry.seriesCode > 0 && entry.freeCount > 0;
  }
}

export function resolveTafelEntryOrFallback(
  entry: TafelEntry,
  formatPool?: readonly TafelEntry[],
  partnerId: TafelEntryId | null = null,
  nowMs: number = Date.now(),
): TafelEntry {
  if (hasTafelEntryData(entry, nowMs)) {
    return entry;
  }
  const staticCandidates = (formatPool ?? []).filter(
    (candidate) => !candidate.isData && candidate.format === entry.format,
  );
  const preferred =
    staticCandidates.find((candidate) => candidate.id !== partnerId) ??
    staticCandidates[0];
  return preferred ?? STATIC_FALLBACK_BY_FORMAT[entry.format];
}

export function selectTafelForSlot(
  list: readonly TafelEntry[],
  step: number,
  partnerId: TafelEntryId | null,
  currentId: TafelEntryId | null = null,
): TafelEntry | null {
  if (list.length === 0) {
    return null;
  }
  const startIndex = ((step % list.length) + list.length) % list.length;
  if (list.length === 1) {
    return list[0] ?? null;
  }

  // Bevorzuge eine Tafel, die sich sowohl vom Partner als auch von der aktuellen unterscheidet.
  for (let offset = 0; offset < list.length; offset++) {
    const candidate = list[(startIndex + offset) % list.length];
    if (candidate && candidate.id !== partnerId && candidate.id !== currentId) {
      return candidate;
    }
  }

  // Bei genau zwei Tafeln (z. B. lkw + drink ohne API-Daten) belegt der Partner
  // die einzige Alternative: trotzdem wechseln statt einzufrieren.
  for (let offset = 0; offset < list.length; offset++) {
    const candidate = list[(startIndex + offset) % list.length];
    if (candidate && candidate.id !== currentId) {
      return candidate;
    }
  }

  return list[startIndex] ?? null;
}

export function toLaufbandItem(entry: TafelEntry): LaufbandItem {
  if ("kind" in entry) {
    if (entry.kind === "info") {
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: entry.kicker,
        text: [entry.value, entry.title, entry.text]
          .filter((part): part is string => Boolean(part))
          .join(" · "),
        avatar: entry.avatar,
        href: entry.href,
      };
    }
    if (entry.kind === "custom") {
      return {
        id: entry.id,
        tone: entry.tone,
        kicker: entry.buyerName,
        text: entry.text,
        href: entry.href,
      };
    }
    const summary = entry.rows
      .slice(0, 3)
      .map((row) => `#${row.rank} ${row.name} (${row.value})`)
      .join(" · ");
    return {
      id: entry.id,
      tone: entry.tone,
      kicker: entry.kicker,
      text: entry.href ? `${summary} →` : summary,
      href: entry.href,
    };
  }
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
        text: entry.href
          ? "Förderband-Spaghetti? Nicht mit uns. → Verzeichnis"
          : "Förderband-Spaghetti? Nicht mit uns.",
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
        text: entry.href
          ? "Heute schon genormt? + Neue Norm"
          : "Heute schon genormt?",
        href: entry.href,
      };
    case "ueberstunden":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Überstunden sind eine Investition in deine Zukunft. Vor allem in unsere.",
      };
    case "wochenende":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Förderbänder kennen kein Wochenende. Warum verlangst du dann eins?",
      };
    case "flxwdns":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Heißt es jetzt FlxwDNS oder DNSFlxw? Niemand weiß!",
      };
    case "strom99":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Kein Strom? Die Ursache ist zu 99 % FlxwDNS.",
      };
    case "hohoho":
      return { id: entry.id, tone: entry.tone, text: "Ho, Ho, Ho" };
    case "fuerdich":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "IBSO ist für dich da! Nur solange du arbeitest.",
      };
    case "supervisor":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Probleme? Wie machen wa's? Bei Fragen an den Supervisor wenden.",
      };
    case "aufzug":
      return {
        id: entry.id,
        tone: entry.tone,
        text: "Der Spaceelevator darf nicht zu Vergnügungszwecken verwendet werden.",
      };
    case "normiert":
    case "weihnacht":
    case "kekse":
    case "gruender":
    case "galaxie":
    case "muenzhandel": {
      const [kicker, ...rest] = gagTafelParts(entry.id);
      return {
        id: entry.id,
        tone: entry.tone,
        kicker,
        text: rest.join(" "),
      };
    }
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
