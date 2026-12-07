import { z } from "zod";

export type SchemaOf<TOutput, TInput = TOutput> = z.ZodType<TOutput, TInput>;

export function formatIbsoId(number: number, part = 0): string {
  return `IBSO ${number}${part > 0 ? `-${part}` : ""}`;
}

export function seriesOf(number: number): number {
  return Math.floor(number / 100) * 100;
}

export function groupOf(code: number): number {
  return Math.floor(code / 1000) * 1000;
}

export function groupLabel(groupCode: number): string {
  return `IBSO ${String(groupCode).slice(0, 1)}XXX`;
}

export function defaultBlueprintName(
  number: number,
  part: number,
  title: string,
): string {
  return `${formatIbsoId(number, part)} - ${title.trim()}`;
}

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const authorProfileSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  photo: z.string(),
  isFun: z.boolean(),
});

export type AuthorProfile = z.infer<typeof authorProfileSchema>;

export const authorsResponseSchema = z.object({
  currentProfileId: z.number().int(),
  authors: z.array(authorProfileSchema),
});

export type AuthorsResponse = z.infer<typeof authorsResponseSchema>;

export const groupSchema = z.object({
  code: z.number().int(),
  title: z.string(),
});

export type Group = z.infer<typeof groupSchema>;

export const updateGroupSchema = z.object({
  title: z
    .string()
    .trim()
    .max(200, "Name der Hauptgruppe darf höchstens 200 Zeichen lang sein.")
    .optional()
    .default(""),
});

export type UpdateGroupInput = z.input<typeof updateGroupSchema>;

export const seriesSchema = z.object({
  code: z.number().int(),
  title: z.string(),
  description: z.string(),
  createdById: z.number().int().nullable(),
  createdByName: z.string(),
  createdBy: authorProfileSchema.nullable(),
  createdAt: z.string(),
  normCount: z.number().int().nonnegative(),
  nextNumber: z.number().int().nullable(),
});

export type Series = z.infer<typeof seriesSchema>;

export const createSeriesSchema = z.object({
  code: z
    .number()
    .int("Reihennummer muss eine ganze Zahl sein.")
    .refine(
      (value) => value >= 1000 && value <= 9900 && value % 100 === 0,
      "Reihennummer muss ein Hunderter zwischen 1000 und 9900 sein (z. B. 2200).",
    ),
  title: z
    .string()
    .trim()
    .min(1, "Titel der Reihe fehlt.")
    .max(200, "Titel der Reihe darf höchstens 200 Zeichen lang sein."),
  description: z
    .string()
    .trim()
    .max(2000, "Beschreibung darf höchstens 2000 Zeichen lang sein.")
    .optional()
    .default(""),
  createdById: z.number().int().positive().nullable().optional(),
  createdByName: z.string().trim().max(60).optional().default(""),
});

export type CreateSeriesInput = z.input<typeof createSeriesSchema>;

export const updateSeriesSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Titel der Reihe fehlt.")
    .max(200, "Titel der Reihe darf höchstens 200 Zeichen lang sein."),
  description: z
    .string()
    .trim()
    .max(2000, "Beschreibung darf höchstens 2000 Zeichen lang sein.")
    .optional()
    .default(""),
});

export type UpdateSeriesInput = z.input<typeof updateSeriesSchema>;

export const normSchema = z.object({
  id: z.number().int(),
  number: z.number().int(),
  part: z.number().int().nonnegative(),
  ibsoId: z.string(),
  seriesCode: z.number().int(),
  title: z.string(),
  blueprintName: z.string(),
  description: z.string(),
  tags: z.string(),
  createdById: z.number().int().nullable(),
  createdByName: z.string(),
  createdBy: authorProfileSchema.nullable(),
  createdAt: z.string(),
  updatedById: z.number().int().nullable(),
  updatedByName: z.string(),
  updatedBy: authorProfileSchema.nullable(),
  updatedAt: z.string(),
});

export type Norm = z.infer<typeof normSchema>;

export const createNormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Titel fehlt.")
    .max(200, "Titel darf höchstens 200 Zeichen lang sein."),
  blueprintName: z
    .string()
    .trim()
    .max(200, "Bauplanname darf höchstens 200 Zeichen lang sein.")
    .optional()
    .default(""),
  description: z
    .string()
    .trim()
    .max(5000, "Beschreibung darf höchstens 5000 Zeichen lang sein.")
    .optional()
    .default(""),
  tags: z
    .string()
    .trim()
    .max(300, "Tags dürfen höchstens 300 Zeichen lang sein.")
    .optional()
    .default(""),
  seriesCode: z.number().int().positive().optional(),
  partOf: z.number().int().positive().optional(),
  number: z.number().int().positive().optional(),
  createdById: z.number().int().positive().nullable().optional(),
  createdByName: z.string().trim().max(60).optional().default(""),
});

export type CreateNormInput = z.input<typeof createNormSchema>;

export const updateNormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Titel fehlt.")
    .max(200, "Titel darf höchstens 200 Zeichen lang sein."),
  blueprintName: z
    .string()
    .trim()
    .max(200, "Bauplanname darf höchstens 200 Zeichen lang sein.")
    .optional()
    .default(""),
  description: z
    .string()
    .trim()
    .max(5000, "Beschreibung darf höchstens 5000 Zeichen lang sein.")
    .optional()
    .default(""),
  tags: z
    .string()
    .trim()
    .max(300, "Tags dürfen höchstens 300 Zeichen lang sein.")
    .optional()
    .default(""),
  createdById: z.number().int().positive().nullable().optional(),
  createdByName: z.string().trim().max(60).optional(),
  updatedById: z.number().int().positive().nullable().optional(),
  updatedByName: z.string().trim().max(60).optional(),
});

export type UpdateNormInput = z.input<typeof updateNormSchema>;

export const nextNumberSchema = z.object({
  number: z.number().int(),
  part: z.number().int().nonnegative(),
  ibsoId: z.string(),
});

export type NextNumber = z.infer<typeof nextNumberSchema>;

export const normenExportSchema = z.object({
  exported_at: z.string(),
  groups: z.array(groupSchema),
  profiles: z.array(authorProfileSchema),
  series: z.array(seriesSchema),
  norms: z.array(normSchema),
});

export type NormenExport = z.infer<typeof normenExportSchema>;
