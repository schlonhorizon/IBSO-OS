import { z } from "zod";

export const defaultSkinId = "standard";

export interface SkinInfo {
  id: string;
  name: string;
  description: string;
}

export const skinProducts = [
  {
    id: "amtsstube",
    name: "Amtsstube",
    description: "Anmeldefenster mit Reliefrahmen nach Dienststellenstandard.",
  },
  {
    id: "winterdienst",
    name: "Winterdienst",
    description: "Anmeldebereich für Dienststellen mit Heizungsausfall.",
  },
] as const satisfies readonly SkinInfo[];

export const skins = [
  {
    id: defaultSkinId,
    name: "Standard",
    description: "Der amtliche Regelfall. Keine besonderen Vorkommnisse.",
  },
  ...skinProducts,
] as const satisfies readonly SkinInfo[];

export type SkinId = string;

export const skinIdSchema = z
  .string()
  .min(1)
  .max(32)
  .regex(/^[a-z0-9-]+$/);

export const selectSkinSchema = z.object({ skin: skinIdSchema });
export type SelectSkinInput = z.infer<typeof selectSkinSchema>;

export const ownSkinsSchema = z.object({
  selected: skinIdSchema,
  unlocked: z.array(skinIdSchema),
});
export type OwnSkins = z.infer<typeof ownSkinsSchema>;

export function isKnownSkin(id: string) {
  return skins.some((skin) => skin.id === id);
}

export function skinInfo(id: string): SkinInfo | undefined {
  return skins.find((skin) => skin.id === id);
}
