/** Vereinheitlicht Suchtext: Kleinschreibung, ß als ss, ohne Akzente und Umlaut-Punkte. */
export function normalizeSearchText(text: string) {
  return text
    .toLocaleLowerCase("de")
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}
