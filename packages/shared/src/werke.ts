import { z } from "zod";

export const WERK_STATUSES = [
  "geplant",
  "im_bau",
  "in_betrieb",
  "stillgelegt",
] as const;

export type WerkStatus = (typeof WERK_STATUSES)[number];

export const WERK_STATUS_LABELS: Record<WerkStatus, string> = {
  geplant: "Geplant",
  im_bau: "Im Bau",
  in_betrieb: "In Betrieb",
  stillgelegt: "Stillgelegt",
};

export const werkStatusSchema = z.enum(WERK_STATUSES, {
  error: "Ungültiger Werkstatus.",
});

export const WERK_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const WERK_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type WerkImageType = (typeof WERK_IMAGE_TYPES)[number];

export const werkInputSchema = z.object({
  name: z
    .string({ error: "Bitte einen Werksnamen angeben." })
    .trim()
    .min(1, "Bitte einen Werksnamen angeben.")
    .max(80, "Der Werksname darf höchstens 80 Zeichen lang sein."),
  description: z
    .string({ error: "Ungültige Beschreibung." })
    .trim()
    .max(2000, "Die Beschreibung darf höchstens 2000 Zeichen lang sein.")
    .default(""),
  status: werkStatusSchema.default("geplant"),
  responsibleId: z
    .number({ error: "Ungültiger Verantwortlicher." })
    .int("Ungültiger Verantwortlicher.")
    .positive("Ungültiger Verantwortlicher.")
    .nullable()
    .default(null),
});

export type WerkInput = z.input<typeof werkInputSchema>;
export type WerkOutput = z.output<typeof werkInputSchema>;

export const werkListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: werkStatusSchema.optional(),
  archived: z.enum(["hide", "include"]).optional(),
});

export type WerkListQuery = z.infer<typeof werkListQuerySchema>;

export const werkSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  description: z.string(),
  status: werkStatusSchema,
  responsible: z
    .object({ id: z.number().int(), slug: z.string(), name: z.string() })
    .nullable(),
  /** Relative API-URL des Titelbilds, `null` ohne Bild. */
  imageUrl: z.string().nullable(),
  createdBy: z.object({ id: z.number().int(), name: z.string() }).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable(),
});

export type Werk = z.infer<typeof werkSchema>;
