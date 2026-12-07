import { z } from "zod";

export const TEAM_STATUSES = [
  "im Dienst",
  "in der Kantine",
  "vom Fließband gefallen",
  "verschollen in der Höhle",
] as const;

export type TeamStatus = (typeof TEAM_STATUSES)[number];

export const teamStatusSchema = z.enum(TEAM_STATUSES, {
  error: "Ungültiger Mitarbeiter-Status.",
});

export const clearanceLevelSchema = z
  .number({
    error: "Sicherheitsfreigabe muss eine Zahl zwischen 1 und 5 sein.",
  })
  .int("Sicherheitsfreigabe muss eine ganze Zahl zwischen 1 und 5 sein.")
  .min(1, "Sicherheitsfreigabe muss mindestens 1 sein.")
  .max(5, "Sicherheitsfreigabe darf höchstens 5 sein.");

export function formatPersonnelNumber(profileId: number): string {
  return `IBSO-PN-${String(profileId).padStart(4, "0")}`;
}

export const teamMemberSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
  photo: z.string(),
  isAdmin: z.boolean(),
  isFun: z.boolean(),
  personnelNumber: z.string(),
  title: z.string(),
  specialty: z.string(),
  favoritePart: z.string(),
  motto: z.string(),
  bio: z.string(),
  payGrade: z.string(),
  clearanceLevel: clearanceLevelSchema,
  favoriteResource: z.string(),
  status: teamStatusSchema,
  updatedAt: z.string(),
});

export type TeamMember = z.infer<typeof teamMemberSchema>;

export const updateProfileDetailsSchema = z.object({
  title: z
    .string()
    .trim()
    .max(80, "Funktion darf höchstens 80 Zeichen lang sein.")
    .optional()
    .default(""),
  specialty: z
    .string()
    .trim()
    .max(120, "Spezialgebiet darf höchstens 120 Zeichen lang sein.")
    .optional()
    .default(""),
  favoritePart: z
    .string()
    .trim()
    .max(120, "Lieblingsbauteil darf höchstens 120 Zeichen lang sein.")
    .optional()
    .default(""),
  motto: z
    .string()
    .trim()
    .max(160, "Motto darf höchstens 160 Zeichen lang sein.")
    .optional()
    .default(""),
  bio: z
    .string()
    .trim()
    .max(2000, "Über mich darf höchstens 2000 Zeichen lang sein.")
    .optional()
    .default(""),
  payGrade: z
    .string()
    .trim()
    .max(80, "Gehaltsstufe darf höchstens 80 Zeichen lang sein.")
    .optional()
    .default(""),
  clearanceLevel: clearanceLevelSchema.optional().default(1),
  favoriteResource: z
    .string()
    .trim()
    .max(120, "Lieblingsressource darf höchstens 120 Zeichen lang sein.")
    .optional()
    .default(""),
  status: teamStatusSchema.optional().default("im Dienst"),
});

export type UpdateProfileDetailsInput = z.input<
  typeof updateProfileDetailsSchema
>;

export type UpdateProfileDetailsOutput = z.output<
  typeof updateProfileDetailsSchema
>;

export const teamNormSchema = z.object({
  id: z.number().int(),
  number: z.number().int(),
  part: z.number().int().nonnegative(),
  ibsoId: z.string(),
  seriesCode: z.number().int(),
  title: z.string(),
  blueprintName: z.string(),
  createdById: z.number().int().nullable(),
  createdByName: z.string(),
  createdBy: z
    .object({
      id: z.number().int(),
      slug: z.string(),
      name: z.string(),
    })
    .nullable()
    .optional(),
});

export type TeamNorm = z.infer<typeof teamNormSchema>;
