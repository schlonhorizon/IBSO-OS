import { gameData } from "@ibso/shared/gamedata";

export const collectibles = {
  Desc_Crystal_C: "Blaue Energieschnecken",
  Desc_Crystal_mk2_C: "Gelbe Energieschnecken",
  Desc_Crystal_mk3_C: "Violette Energieschnecken",
  Desc_WAT1_C: "Somersloops",
  Desc_WAT2_C: "Mercer-Sphären",
  Desc_HardDrive_C: "Festplatten",
};

/** Deutscher Anzeigename zu einem Spielschlüssel; ohne Treffer der Schlüssel selbst. */
export function label(id: string) {
  return (
    (Object.hasOwn(collectibles, id)
      ? collectibles[id as keyof typeof collectibles]
      : undefined) ??
    gameData.items[id]?.nameDe ??
    gameData.items[id]?.nameEn ??
    gameData.buildings[id]?.nameEn ??
    gameData.recipes[id]?.nameEn ??
    gameData.schematics[id]?.nameEn ??
    id
  );
}
