import { z } from "zod";
import { tafelDesignSchema, tafelTextSchema } from "./tafeln.ts";

/** Belohnung fürs Anlegen einer Norm; die Inbetriebnahme eines Werks zahlt dasselbe. */
const normReward = 30;

export const coinRules = {
  startingBalance: 0,
  reward: {
    norm: normReward,
    werk: normReward,
    reply: 3,
    reaction: 1,
    tafel: 1,
  },
  prices: {
    bronze: 12,
    silver: 25,
    gold: 45,
    neon: 60,
    hazard: 35,
    inspection: 8,
    mug: 20,
    shirt: 25,
    mobile: 12,
    desktop: 15,
    "sick-note": 10,
    "parking-permit": 18,
    loginEffect: { once: 15, permanent: 90 },
    amtsstube: 60,
    winterdienst: 60,
    "name-blue": 32,
    "name-orange": 32,
    "name-green": 32,
    "style-marquee": 40,
    "style-neon": 40,
    "style-gold": 40,
    "style-festive": 40,
    "style-glitch": 40,
    employee: 75,
    "tafel-s": 60,
    spotlight: 100,
    "tafel-l": 150,
  },
  visibilityPulseMs: 15_000,
  visibilityMaxGapMs: 25_000,
  tafelRewardMs: 120_000,
  tafelDailyLimit: 12,
  spotlightMs: 24 * 60 * 60 * 1000,
  maxAdjustment: 100_000,
  maxTransfer: 10_000,
  titles: [
    { minimum: 0, name: "Obdachlos" },
    { minimum: 10, name: "Armer Schlucker" },
    { minimum: 30, name: "Geringverdiener" },
    { minimum: 100, name: "Mittelstand" },
    { minimum: 250, name: "Mittelstand nach Merz'scher Definition" },
    { minimum: 600, name: "Kann sich eine RTX 5090 leisten" },
    { minimum: 1500, name: "Bill-Gates-Level" },
  ],
} as const;

export function titleForEarned(earned: number): string {
  for (let i = coinRules.titles.length - 1; i >= 0; i -= 1) {
    const entry = coinRules.titles[i];
    if (entry && earned >= entry.minimum) {
      return entry.name;
    }
  }
  return coinRules.titles[0].name;
}

export const shopKinds = [
  "frame",
  "download",
  "print",
  "confetti",
  "login-effect",
  "skin",
  "name-color",
  "name-style",
  "spotlight",
] as const;
export type ShopKind = (typeof shopKinds)[number];

export const loginEffectProducts = {
  confetti: {
    name: "Konfetti",
    description:
      "Amtlich freigegebener Papierschnipselregen zum Dienstantritt.",
  },
  "christmas-confetti": {
    name: "Weihnachtskonfetti",
    description:
      "Saisonale Freigabe mit Sternen und Geschenkboxen gemäß Winterdienstanweisung.",
  },
  snowfall: {
    name: "Schneefall",
    description:
      "Kontrollierter Niederschlag im Anmeldebereich, räumt sich selbstständig nach fünf Sekunden.",
  },
  fireworks: {
    name: "Feuerwerk",
    description:
      "Genehmigte Höhenpyrotechnik für besondere Schichtbeginne ohne Rußentwicklung.",
  },
  "fairy-lights": {
    name: "Lichterkette",
    description:
      "Festliche Oberleitung fährt von oben ins Sichtfeld ein und prüft alle Fassungen.",
  },
  "rudolf-melts": {
    name: "Rudolf schmilzt",
    description:
      "Das Gemeinschaftskonto verliert kurzzeitig an Standfestigkeit und zieht sich in eine Pfütze zurück.",
  },
} as const;

export type LoginEffectId = keyof typeof loginEffectProducts;

const loginEffectModeSchema = z.enum(["once", "permanent"], {
  message: "Bitte wähle „einmalig“ oder „dauerhaft“.",
});
export type LoginEffectMode = z.infer<typeof loginEffectModeSchema>;

export const activeLoginEffectSchema = z.object({
  effectId: z
    .enum(Object.keys(loginEffectProducts) as LoginEffectId[], {
      message: "Dieser Login-Effekt ist nicht registriert.",
    })
    .nullable(),
});

export const loginEffectEnabledSchema = z.object({
  enabled: z.boolean({
    message: "Bitte wähle, ob der Login-Effekt gezeigt werden soll.",
  }),
});

export const profileFrames = [
  "bronze",
  "silver",
  "gold",
  "neon",
  "hazard",
] as const;
export const nameColors = ["blue", "orange", "green"] as const;
export const nameStyles = [
  "marquee",
  "neon",
  "gold",
  "festive",
  "glitch",
] as const;
export const shopDocumentTypes = [
  "sick-note",
  "parking-permit",
  "employee",
] as const;
export type ProfileFrame = (typeof profileFrames)[number];
export type NameColor = (typeof nameColors)[number];
export type NameStyle = (typeof nameStyles)[number];
export type ShopDocumentType = (typeof shopDocumentTypes)[number];

export const personalTextMaxLength = 80;

export const personalFieldTypes = ["text", "boolean"] as const;
export type PersonalFieldType = (typeof personalFieldTypes)[number];

export const personalFieldSchema = z.object({
  key: z.string().min(1).max(32),
  label: z.string().min(1).max(60),
  type: z.enum(personalFieldTypes),
  defaultValue: z.union([z.string().max(personalTextMaxLength), z.boolean()]),
  maxLength: z.number().int().min(1).max(personalTextMaxLength).optional(),
  placeholder: z.string().max(personalTextMaxLength).optional(),
});
export type PersonalField = z.infer<typeof personalFieldSchema>;

export const personalValueSchema = z.union([
  z
    .string()
    .max(
      personalTextMaxLength,
      `Eigener Text darf höchstens ${personalTextMaxLength} Zeichen lang sein.`,
    ),
  z.boolean(),
]);

export const personalizationSchema = z
  .record(z.string().min(1).max(32), personalValueSchema)
  .refine(
    (entries) => Object.keys(entries).length <= 10,
    "Zu viele Personalisierungsfelder.",
  );
export type PersonalValues = z.infer<typeof personalizationSchema>;

export function sanitizePersonalText(
  value: string,
  maxLength?: number,
): string {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Entfernt Steuerzeichen aus freien Nutzereingaben
  const cleaned = value.replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
  const limit = Math.min(
    maxLength ?? personalTextMaxLength,
    personalTextMaxLength,
  );
  return cleaned.length > limit ? cleaned.slice(0, limit).trimEnd() : cleaned;
}

export function defaultPersonalValues(
  fields: readonly PersonalField[] | null | undefined,
): PersonalValues {
  const values: PersonalValues = {};
  if (!fields) return values;
  for (const field of fields) {
    values[field.key] = field.defaultValue;
  }
  return values;
}

export const purchaseSchema = z.object({
  text: tafelTextSchema.optional(),
  design: tafelDesignSchema.optional(),
  personalization: personalizationSchema.optional(),
  loginEffectMode: loginEffectModeSchema.optional(),
});
export type PurchaseInput = z.input<typeof purchaseSchema>;

export const tafelUpdateSchema = z.object({
  text: tafelTextSchema,
  design: tafelDesignSchema,
});
export type TafelUpdateInput = z.input<typeof tafelUpdateSchema>;

export const transferSchema = z.object({
  amount: z
    .number({ message: "Bitte gib einen gültigen Coin-Betrag an." })
    .int("Bitte gib eine ganze Zahl an.")
    .positive("Bitte gib mindestens 1 Coin an.")
    .max(
      coinRules.maxTransfer,
      `Höchstens ${coinRules.maxTransfer} Coins pro Überweisung.`,
    ),
});

export const adjustmentSchema = z.object({
  amount: z
    .number({ message: "Bitte gib einen gültigen Coin-Betrag an." })
    .int("Bitte gib eine ganze Zahl an.")
    .min(
      -coinRules.maxAdjustment,
      `Der Betrag darf mindestens -${coinRules.maxAdjustment} Coins sein.`,
    )
    .max(
      coinRules.maxAdjustment,
      `Der Betrag darf höchstens ${coinRules.maxAdjustment} Coins sein.`,
    )
    .refine((amount) => amount !== 0, "Der Korrekturbetrag darf nicht 0 sein."),
  memo: z
    .string()
    .trim()
    .min(1, "Bitte gib einen Aktenvermerk an.")
    .max(160, "Der Aktenvermerk darf höchstens 160 Zeichen lang sein."),
});

export const visibilitySchema = z.object({
  visible: z.boolean(),
});

export const coinEntryKinds = [
  "norm",
  "werk",
  "reply",
  "reaction",
  "tafel",
  "transfer",
  "adjustment",
  "purchase",
] as const;

export type CoinEntryKind = (typeof coinEntryKinds)[number];
