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
    };
