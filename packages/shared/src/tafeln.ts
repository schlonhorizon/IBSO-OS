import { z } from "zod";

export const tafelAuthorSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  photo: z.string().optional().default(""),
  isFun: z.boolean().optional().default(false),
});

export type TafelAuthor = z.infer<typeof tafelAuthorSchema>;

export const tafelNormSchema = z.object({
  id: z.number().int(),
  number: z.number().int(),
  part: z.number().int().nonnegative().optional().default(0),
  ibsoId: z.string(),
  seriesCode: z.number().int(),
  title: z.string(),
  blueprintName: z.string().optional().default(""),
  createdById: z.number().int().nullable().optional().default(null),
  createdByName: z.string().optional().default(""),
  createdBy: tafelAuthorSchema.nullable().optional().default(null),
  createdAt: z.string(),
});

export type TafelNorm = z.infer<typeof tafelNormSchema>;

export const tafelSeriesSchema = z.object({
  code: z.number().int(),
  title: z.string().optional().default(""),
});

export type TafelSeries = z.infer<typeof tafelSeriesSchema>;

export const tafelProfileSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  photo: z.string().optional().default(""),
  isFun: z.boolean().optional().default(false),
});

export type TafelProfile = z.infer<typeof tafelProfileSchema>;

export const tafelNormListSchema = z.array(tafelNormSchema);
export const tafelSeriesListSchema = z.array(tafelSeriesSchema);
export const tafelProfileListSchema = z.array(tafelProfileSchema);

export interface TafelDataSnapshot {
  norms: readonly TafelNorm[] | null;
  series: readonly TafelSeries[] | null;
  profiles: readonly TafelProfile[] | null;
}

export const tafelFormats = ["s", "m", "l"] as const;
export type TafelFormat = (typeof tafelFormats)[number];

export const tafelTextMaxLength = 60;

export const tafelCustomColors = [
  "orange",
  "neon",
  "green",
  "yellow",
  "blue",
  "blueprint",
  "alert",
  "dusk",
  "paper",
  "pink",
] as const;
export type TafelCustomColor = (typeof tafelCustomColors)[number];

export const tafelCustomPatterns = [
  "solid",
  "stripes",
  "grid",
  "dots",
  "scanlines",
  "truss",
] as const;
export type TafelCustomPattern = (typeof tafelCustomPatterns)[number];

export const tafelCustomIcons = [
  "megaphone",
  "star",
  "trophy",
  "zap",
  "wrench",
  "flame",
  "rocket",
  "crown",
  "bell",
  "sparkles",
  "shield",
  "none",
] as const;
export type TafelCustomIcon = (typeof tafelCustomIcons)[number];

export const tafelDesignSchema = z.object({
  color: z.enum(tafelCustomColors),
  pattern: z.enum(tafelCustomPatterns),
  icon: z.enum(tafelCustomIcons),
});
export type TafelDesign = z.infer<typeof tafelDesignSchema>;

export const defaultTafelDesign: TafelDesign = {
  color: "orange",
  pattern: "stripes",
  icon: "megaphone",
};

export function normalizeTafelFormat(value: unknown): TafelFormat {
  if (value === "s" || value === "m" || value === "l") {
    return value;
  }
  return "m";
}

export function normalizeTafelDesign(value: unknown): TafelDesign {
  if (!value || typeof value !== "object") {
    return { ...defaultTafelDesign };
  }
  const raw = value as Record<string, unknown>;
  const color = (tafelCustomColors as readonly string[]).includes(
    String(raw.color ?? ""),
  )
    ? (raw.color as TafelCustomColor)
    : defaultTafelDesign.color;
  const pattern = (tafelCustomPatterns as readonly string[]).includes(
    String(raw.pattern ?? ""),
  )
    ? (raw.pattern as TafelCustomPattern)
    : defaultTafelDesign.pattern;
  const icon = (tafelCustomIcons as readonly string[]).includes(
    String(raw.icon ?? ""),
  )
    ? (raw.icon as TafelCustomIcon)
    : defaultTafelDesign.icon;
  return { color, pattern, icon };
}

export function cleanTafelText(value: string): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Entfernt Steuerzeichen aus freien Nutzereingaben
  return value.replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
}

export const tafelTextSchema = z
  .string({ error: "Bitte gib einen Text für deine Tafel ein." })
  .transform(cleanTafelText)
  .pipe(
    z
      .string()
      .min(1, "Bitte gib einen Text für deine Tafel ein.")
      .max(
        tafelTextMaxLength,
        `Der Tafeltext darf höchstens ${tafelTextMaxLength} Zeichen lang sein.`,
      ),
  );

export const tafelTones = [
  "green",
  "yellow",
  "neon",
  "paper",
  "orange",
  "pink",
  "blue",
  "gradient",
  "sky",
  "accent",
  "stripes",
  "dots",
  "blueprint",
  "alert",
  "stamp",
  "dusk",
  "belt",
  "form",
  "warn",
  "snow",
  "sunny",
  "notice",
  "forbid",
] as const;
export type TafelTone = (typeof tafelTones)[number];

export const tafelInfoLimits = {
  id: 80,
  sourceId: 60,
  kicker: 40,
  title: 60,
  text: 160,
  value: 12,
  href: 200,
  avatar: 500,
} as const;

export function normalizeTafelTone(value: unknown): TafelTone {
  return (tafelTones as readonly unknown[]).includes(value)
    ? (value as TafelTone)
    : "neon";
}

function limitedTafelText(max: number) {
  return z
    .string()
    .transform(cleanTafelText)
    .transform((text) => text.slice(0, max).trim());
}

function optionalTafelText(max: number) {
  return limitedTafelText(max)
    .optional()
    .transform((text) => (text ? text : undefined));
}

const tafelInfoHrefSchema = z
  .string()
  .transform((href) => href.trim())
  .transform((href) =>
    href.startsWith("/") && !href.startsWith("//") && href.length <= 200
      ? href
      : undefined,
  )
  .optional();

const tafelInfoAvatarSchema = z
  .string()
  .transform((src) => src.trim())
  .transform((src) =>
    src.startsWith("/") && !src.startsWith("//") ? src : undefined,
  )
  .optional();

const tafelInfoExpiresSchema = z
  .string()
  .refine((value) => Number.isFinite(Date.parse(value)), {
    message: "expiresAt muss ein gültiger Zeitstempel sein.",
  })
  .optional();

/**
 * Daten-Tafel „info“: Andere Module melden Text, Zahl und Foto; die Darstellung
 * bleibt im Tafeln-Modul. Unbekannte Formate und Töne werden auf `m` bzw. `neon`
 * zurückgesetzt, Texte bereinigt und gekürzt, nur interne Pfade als Link und
 * Foto zugelassen.
 */
export const tafelInfoSchema = z.object({
  id: limitedTafelText(tafelInfoLimits.id).pipe(z.string().min(1)),
  sourceId: limitedTafelText(tafelInfoLimits.sourceId).pipe(z.string().min(1)),
  format: z.enum(tafelFormats).catch("m"),
  tone: z.enum(tafelTones).catch("neon"),
  kicker: optionalTafelText(tafelInfoLimits.kicker),
  title: limitedTafelText(tafelInfoLimits.title),
  text: optionalTafelText(tafelInfoLimits.text),
  value: optionalTafelText(tafelInfoLimits.value),
  avatar: tafelInfoAvatarSchema,
  href: tafelInfoHrefSchema,
  expiresAt: tafelInfoExpiresSchema,
});

export function normalizeTafelInfo(
  value: unknown,
): ContributedInfoTafel | null {
  const parsed = tafelInfoSchema.safeParse(value);
  if (!parsed.success) {
    return null;
  }
  const { data } = parsed;
  return {
    kind: "info",
    id: data.id,
    sourceId: data.sourceId,
    format: data.format,
    tone: data.tone,
    ...(data.kicker !== undefined && { kicker: data.kicker }),
    title: data.title,
    ...(data.text !== undefined && { text: data.text }),
    ...(data.value !== undefined && { value: data.value }),
    ...(data.avatar !== undefined && { avatar: data.avatar }),
    ...(data.href !== undefined && { href: data.href }),
    ...(data.expiresAt !== undefined && { expiresAt: data.expiresAt }),
  };
}

export interface ContributedRankingRow {
  rank: number;
  name: string;
  value: string;
  slug?: string;
}

export type ContributedTafel =
  | {
      kind: "custom";
      id: string;
      format: TafelFormat;
      text: string;
      buyerName: string;
      buyerSlug?: string;
      design: TafelDesign;
      expiresAt: string;
      href?: string;
    }
  | {
      kind: "ranking";
      id: string;
      format: TafelFormat;
      kicker: string;
      title: string;
      rows: readonly ContributedRankingRow[];
      href?: string;
    }
  | ContributedInfoTafel;

export interface ContributedInfoTafel {
  kind: "info";
  id: string;
  sourceId: string;
  format: TafelFormat;
  tone: TafelTone;
  kicker?: string;
  title: string;
  text?: string;
  value?: string;
  avatar?: string;
  href?: string;
  expiresAt?: string;
}
