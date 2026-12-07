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
