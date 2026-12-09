const numbers = new Intl.NumberFormat("de-DE");
const percent = new Intl.NumberFormat("de-DE", {
  maximumFractionDigits: 1,
});

export const formatNumber = (value: number) => numbers.format(value);
export const formatShare = (value: number, total: number) =>
  total > 0 ? `${percent.format((value / total) * 100)} %` : "–";

/** Vorzeichen immer sichtbar, Minus als echtes Minuszeichen. */
export function formatSigned(value: number) {
  const text = numbers.format(Math.abs(value));
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : "±0";
}

export interface ChartDatum {
  id: string;
  label: string;
  value: number;
  tone?: import("./palette").ChartTone;
}

/** Kurzfassung für aria-label: die größten Einträge mit Zahl. */
export function summarize(
  data: ReadonlyArray<{ label: string; value: number }>,
  unit = "",
  limit = 4,
) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  if (data.length === 0 || total === 0) return "Keine Werte vorhanden.";
  const top = [...data]
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map((item) => `${item.label} ${formatNumber(item.value)}`);
  const more = data.length > limit ? `, ${data.length - limit} weitere` : "";
  return `Gesamt ${formatNumber(total)}${unit ? ` ${unit}` : ""}. ${top.join(", ")}${more}.`;
}
