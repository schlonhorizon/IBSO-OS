import { z } from "zod";

export const coinRules = {
  startingBalance: 0,
  reward: {
    norm: 30,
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
    confetti: 15,
    "name-blue": 32,
    "name-orange": 32,
    "name-green": 32,
    employee: 75,
    spotlight: 100,
  },
  visibilityPulseMs: 15_000,
  visibilityMaxGapMs: 25_000,
  tafelRewardMs: 120_000,
  tafelDailyLimit: 12,
  spotlightMs: 24 * 60 * 60 * 1000,
  maxAdjustment: 100_000,
  maxTransfer: 10_000,
  titles: [
    { minimum: 0, name: "Anwärter der Münzstelle" },
    { minimum: 30, name: "Registraturassistent" },
    { minimum: 100, name: "Sachbearbeiter der Münzstelle" },
    { minimum: 250, name: "Oberrevisor für Normenertrag" },
    { minimum: 500, name: "Leitung der Intergalaktischen Münzstelle" },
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
  "name-color",
  "spotlight",
] as const;
export type ShopKind = (typeof shopKinds)[number];

export const profileFrames = [
  "bronze",
  "silver",
  "gold",
  "neon",
  "hazard",
] as const;
export const nameColors = ["blue", "orange", "green"] as const;
export const shopDocumentTypes = [
  "sick-note",
  "parking-permit",
  "employee",
] as const;
export type ProfileFrame = (typeof profileFrames)[number];
export type NameColor = (typeof nameColors)[number];
export type ShopDocumentType = (typeof shopDocumentTypes)[number];

const spotlightText = z
  .string()
  .trim()
  .min(1, "Bitte gib einen Text für deine Tafel ein.")
  .max(160, "Der Tafeltext darf höchstens 160 Zeichen lang sein.");

export const purchaseSchema = z.object({
  text: spotlightText.optional(),
});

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
  "reply",
  "reaction",
  "tafel",
  "transfer",
  "adjustment",
  "purchase",
] as const;

export type CoinEntryKind = (typeof coinEntryKinds)[number];
