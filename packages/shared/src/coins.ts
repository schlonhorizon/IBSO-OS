import { z } from "zod";

export const coinRules = {
  reward: { norm: 30, reply: 3, reaction: 1, tafel: 1 },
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

export const shopKinds = [
  "frame",
  "download",
  "print",
  "confetti",
  "name-color",
  "spotlight",
] as const;
export type ShopKind = (typeof shopKinds)[number];

export const profileFrames = ["bronze", "silver", "gold", "neon", "hazard"] as const;
export const nameColors = ["blue", "orange", "green"] as const;
export const shopDocumentTypes = ["sick-note", "parking-permit", "employee"] as const;
export type ProfileFrame = (typeof profileFrames)[number];
export type NameColor = (typeof nameColors)[number];

const spotlightText = z.string().trim().min(1).max(160);
export const purchaseSchema = z.object({
  text: spotlightText.optional(),
});
export const transferSchema = z.object({
  amount: z.number().int().positive().max(coinRules.maxTransfer),
});
export const adjustmentSchema = z.object({
  amount: z.number().int().min(-coinRules.maxAdjustment).max(coinRules.maxAdjustment)
    .refine((amount) => amount !== 0),
  memo: z.string().trim().min(1).max(160),
});
export const visibilitySchema = z.object({ visible: z.boolean() });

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
