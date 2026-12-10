import { z } from "zod";

export const resetAreas = ["coins", "feed", "norms", "werke", "all"] as const;
export type ResetArea = (typeof resetAreas)[number];

export function resetConfirmation(area: ResetArea) {
  return area === "norms" ? "NORMEN LÖSCHEN" : "ZURÜCKSETZEN";
}

export const resetRequestSchema = z
  .object({
    area: z.enum(resetAreas),
    confirmation: z.string(),
  })
  .refine(({ area, confirmation }) => confirmation === resetConfirmation(area));
