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

// ---------------------------------------------------------------------------
// Rezept, Lieferungen, Strom und Kapazität
// ---------------------------------------------------------------------------

export const WERK_POSITION_KINDS = ["input", "output"] as const;
export type WerkPositionKind = (typeof WERK_POSITION_KINDS)[number];

export const RECIPE_MODES = ["simple", "plan"] as const;
export type RecipeMode = (typeof RECIPE_MODES)[number];

export const RECIPE_MODE_LABELS: Record<RecipeMode, string> = {
  simple: "Einfach",
  plan: "Detailplanung",
};

export const MAX_RATE_PER_MINUTE = 1_000_000;
export const MAX_POWER_MW = 1_000_000;

const rateField = z
  .number({ error: "Bitte eine Menge pro Minute angeben." })
  .positive("Die Menge pro Minute muss größer als 0 sein.")
  .max(MAX_RATE_PER_MINUTE, "Die Menge pro Minute ist zu groß.");

const productField = z
  .string({ error: "Bitte ein Produkt wählen." })
  .trim()
  .min(1, "Bitte ein Produkt wählen.")
  .max(120, "Ungültiges Produkt.");

/** Felder einer Rezept-Position; `kind` ist beim Ändern fest. */
export const werkPositionFieldsSchema = z.object({
  product: productField,
  rate: rateField,
  byproduct: z.boolean({ error: "Ungültiges Nebenprodukt." }).default(false),
  reserve: z
    .number({ error: "Ungültige Reserve." })
    .min(0, "Die Reserve darf nicht negativ sein.")
    .max(MAX_RATE_PER_MINUTE, "Die Reserve ist zu groß.")
    .default(0),
});

export const werkPositionInputSchema = werkPositionFieldsSchema
  .extend({
    kind: z.enum(WERK_POSITION_KINDS, { error: "Ungültige Rezept-Art." }),
  })
  .refine((value) => value.reserve <= value.rate, {
    path: ["reserve"],
    message: "Die Reserve darf die Produktionsmenge nicht übersteigen.",
  });

export const werkPositionUpdateSchema = werkPositionFieldsSchema.refine(
  (value) => value.reserve <= value.rate,
  {
    path: ["reserve"],
    message: "Die Reserve darf die Produktionsmenge nicht übersteigen.",
  },
);

export type WerkPositionInput = z.input<typeof werkPositionInputSchema>;
export type WerkPositionUpdate = z.input<typeof werkPositionUpdateSchema>;
export type WerkPositionOutput = z.output<typeof werkPositionInputSchema>;
export type WerkPositionUpdateOutput = z.output<
  typeof werkPositionUpdateSchema
>;

export const werkPowerInputSchema = z.object({
  consumptionMw: z
    .number({ error: "Bitte den Stromverbrauch in MW angeben." })
    .min(0, "Der Stromverbrauch darf nicht negativ sein.")
    .max(MAX_POWER_MW, "Der Stromverbrauch ist zu groß."),
  generationMw: z
    .number({ error: "Bitte die Stromerzeugung in MW angeben." })
    .min(0, "Die Stromerzeugung darf nicht negativ sein.")
    .max(MAX_POWER_MW, "Die Stromerzeugung ist zu groß."),
});

export type WerkPowerInput = z.input<typeof werkPowerInputSchema>;

export const werkDeliveryInputSchema = z.object({
  fromWerkId: z
    .number({ error: "Bitte das liefernde Werk wählen." })
    .int("Bitte das liefernde Werk wählen.")
    .positive("Bitte das liefernde Werk wählen."),
  product: productField,
  rate: rateField,
});

export type WerkDeliveryInput = z.input<typeof werkDeliveryInputSchema>;

export const werkCapacityQuerySchema = z.object({
  includePlanned: z.enum(["true", "false"]).optional(),
});

export type WerkCapacityQuery = z.infer<typeof werkCapacityQuerySchema>;

export const CAPACITY_STATUSES = ["ok", "reserve", "ueberbucht"] as const;
export type CapacityStatus = (typeof CAPACITY_STATUSES)[number];

export const CAPACITY_STATUS_LABELS: Record<CapacityStatus, string> = {
  ok: "In Ordnung",
  reserve: "Reserve angegriffen",
  ueberbucht: "Überbucht",
};

export const SUPPLY_GAP_REASONS = [
  "stillgelegt",
  "archiviert",
  "nicht_in_betrieb",
] as const;
export type SupplyGapReason = (typeof SUPPLY_GAP_REASONS)[number];

export const SUPPLY_GAP_LABELS: Record<SupplyGapReason, string> = {
  stillgelegt: "stillgelegt",
  archiviert: "archiviert",
  nicht_in_betrieb: "noch nicht in Betrieb",
};

export type ProductUnit = "items" | "m3";

export const PRODUCT_UNIT_LABELS: Record<ProductUnit, string> = {
  items: "Stück/min",
  m3: "m³/min",
};

const werkRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  status: werkStatusSchema,
  archived: z.boolean(),
});
export type WerkRef = z.infer<typeof werkRefSchema>;

const productFields = {
  product: z.string(),
  productName: z.string(),
  unit: z.enum(["items", "m3"]),
};

export const capacityResultSchema = z.object({
  includePlanned: z.boolean(),
  products: z.array(
    z.object({
      ...productFields,
      produced: z.number(),
      planned: z.number(),
      reserve: z.number(),
      free: z.number(),
      status: z.enum(CAPACITY_STATUSES),
      /** Zählende Werke, die das Produkt erzeugen. */
      producers: z.array(
        z.object({
          werk: werkRefSchema,
          rate: z.number(),
          reserve: z.number(),
        }),
      ),
      /** Zählende Empfänger-Werke und ihre Bezugsmenge, nach Lieferant gruppiert. */
      deliveries: z.array(
        z.object({ from: werkRefSchema, to: werkRefSchema, rate: z.number() }),
      ),
    }),
  ),
  power: z.object({
    generatedMw: z.number(),
    consumedMw: z.number(),
    freeMw: z.number(),
  }),
  undersupplied: z.array(
    z.object({
      werk: werkRefSchema,
      missing: z.array(
        z.object({
          ...productFields,
          from: werkRefSchema,
          rate: z.number(),
          reason: z.enum(SUPPLY_GAP_REASONS),
        }),
      ),
    }),
  ),
});

export type CapacityResult = z.infer<typeof capacityResultSchema>;

const warningSchema = z.object({
  status: z.enum(["reserve", "ueberbucht"]),
  message: z.string(),
});
export type CapacityWarning = z.infer<typeof warningSchema>;

export const werkInputPositionSchema = z.object({
  id: z.number().int(),
  ...productFields,
  rate: z.number(),
});
export type WerkInputPosition = z.infer<typeof werkInputPositionSchema>;

export const werkIncomingDeliverySchema = z.object({
  id: z.number().int(),
  from: werkRefSchema,
  ...productFields,
  rate: z.number(),
  /** `null`: Lieferant liefert, sonst der Grund für die Unterversorgung. */
  gap: z.enum(SUPPLY_GAP_REASONS).nullable(),
});
export type WerkIncomingDelivery = z.infer<typeof werkIncomingDeliverySchema>;

export const werkOutputPositionSchema = z.object({
  id: z.number().int(),
  ...productFields,
  rate: z.number(),
  byproduct: z.boolean(),
  reserve: z.number(),
  planned: z.number(),
  free: z.number(),
  status: z.enum(CAPACITY_STATUSES),
  deliveries: z.array(
    z.object({ id: z.number().int(), to: werkRefSchema, rate: z.number() }),
  ),
});
export type WerkOutputPosition = z.infer<typeof werkOutputPositionSchema>;

export const werkPlanStageSchema = z.object({
  /** Schlüssel der Maschine in den Spieldaten. */
  machine: z.string().trim().min(1).max(120),
  machineName: z.string().trim().min(1).max(120),
  count: z
    .number({ error: "Ungültige Maschinenanzahl." })
    .int("Ungültige Maschinenanzahl.")
    .positive("Ungültige Maschinenanzahl.")
    .max(100_000, "Die Maschinenanzahl ist zu groß."),
  recipe: z.string().trim().min(1).max(120),
  recipeName: z.string().trim().min(1).max(160),
  /** Takt in Prozent, 100 ohne Übertaktung. */
  clockPercent: z
    .number({ error: "Ungültiger Takt." })
    .min(1, "Der Takt muss zwischen 1 und 250 % liegen.")
    .max(250, "Der Takt muss zwischen 1 und 250 % liegen."),
});
export type WerkPlanStage = z.infer<typeof werkPlanStageSchema>;

export const werkPlanSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  stages: z.array(werkPlanStageSchema),
  syncedAt: z.string(),
});
export type WerkPlan = z.infer<typeof werkPlanSchema>;

export const werkRecipeSchema = z.object({
  werkId: z.number().int(),
  mode: z.enum(RECIPE_MODES),
  /** Angehängte Planung, `null` im einfachen Modus oder ohne Planung. */
  plan: werkPlanSchema.nullable(),
  power: z.object({ consumptionMw: z.number(), generationMw: z.number() }),
  inputs: z.array(werkInputPositionSchema),
  deliveries: z.array(werkIncomingDeliverySchema),
  outputs: z.array(werkOutputPositionSchema),
  /** Lieferungen ohne passenden Ausgang (Werk erzeugt das Produkt nicht). */
  orphanDeliveries: z.array(
    z.object({
      id: z.number().int(),
      ...productFields,
      to: werkRefSchema,
      rate: z.number(),
    }),
  ),
});
export type WerkRecipe = z.infer<typeof werkRecipeSchema>;

export const werkDeliverySavedSchema = z.object({
  id: z.number().int(),
  warning: warningSchema.nullable(),
});
export type WerkDeliverySaved = z.infer<typeof werkDeliverySavedSchema>;

// ---------------------------------------------------------------------------
// Detailplanung (Fabrikplaner)
// ---------------------------------------------------------------------------

export const werkModeInputSchema = z.object({
  mode: z.enum(RECIPE_MODES, { error: "Ungültiger Rezept-Modus." }),
});
export type WerkModeInput = z.input<typeof werkModeInputSchema>;

const planRateField = z.object({
  product: productField,
  rate: rateField,
});

/**
 * Übernahme einer Planung aus dem Fabrikplaner. Doppelte Produkte je Liste
 * werden vom Server summiert.
 */
export const werkPlanInputSchema = z.object({
  planId: z
    .number({ error: "Bitte die Plan-Id angeben." })
    .int("Ungültige Plan-Id.")
    .positive("Ungültige Plan-Id."),
  title: z
    .string({ error: "Bitte einen Plantitel angeben." })
    .trim()
    .min(1, "Bitte einen Plantitel angeben.")
    .max(120, "Der Plantitel darf höchstens 120 Zeichen lang sein."),
  stages: z
    .array(werkPlanStageSchema)
    .max(200, "Die Planung hat zu viele Stufen."),
  /** Rohstoff-Eingänge. */
  inputs: z.array(planRateField).max(200, "Zu viele Eingänge."),
  /** Lieferungen aus anderen Werken an dieses Werk. */
  deliveries: z
    .array(
      planRateField.extend({
        fromWerkId: werkDeliveryInputSchema.shape.fromWerkId,
      }),
    )
    .max(200, "Zu viele Lieferungen."),
  /** Ausgänge einschließlich Nebenprodukten. */
  outputs: z
    .array(
      planRateField
        .extend({
          byproduct: z
            .boolean({ error: "Ungültiges Nebenprodukt." })
            .default(false),
          reserve: werkPositionFieldsSchema.shape.reserve,
        })
        .refine((value) => value.reserve <= value.rate, {
          path: ["reserve"],
          message: "Die Reserve darf die Produktionsmenge nicht übersteigen.",
        }),
    )
    .max(200, "Zu viele Ausgänge."),
  power: werkPowerInputSchema,
});
export type WerkPlanInput = z.input<typeof werkPlanInputSchema>;
export type WerkPlanOutput = z.output<typeof werkPlanInputSchema>;

export const werkPlanSavedSchema = z.object({
  werkId: z.number().int(),
  mode: z.enum(RECIPE_MODES),
  planId: z.number().int().nullable(),
  syncedAt: z.string().nullable(),
  /** Kapazitätswarnungen wie bei Lieferungen (#129), leer ohne Befund. */
  warnings: z.array(warningSchema),
});
export type WerkPlanSaved = z.infer<typeof werkPlanSavedSchema>;
