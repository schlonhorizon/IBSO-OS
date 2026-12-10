import {
  type CapacityResult,
  type ProductUnit,
  WERK_STATUS_LABELS,
  type Werk,
  type WerkRecipe,
} from "@ibso/shared";
import { formatNumber } from "./catalog";

export interface WerkOutputOption {
  product: string;
  name: string;
  unit: ProductUnit;
  byproduct: boolean;
}

/** Freie Kapazität eines Produkts aus `GET /api/werke/kapazitaet`. */
export interface ProductCapacity {
  product: string;
  name: string;
  unit: ProductUnit;
  /** Erzeugung über alle Werke in Betrieb. */
  produced: number;
  /** Noch nicht zugesagte Menge ohne Reserve. */
  free: number;
}

/** Nur die Ausgänge des gewählten Werks, nie Eingänge oder Produkte anderer Werke. */
export function werkOutputOptions(recipe: WerkRecipe): WerkOutputOption[] {
  return recipe.outputs.map((output) => ({
    product: output.product,
    name: output.productName,
    unit: output.unit,
    byproduct: output.byproduct,
  }));
}

/**
 * Kapazität des Produkts. Fehlt es in der Antwort, erzeugt kein Werk in
 * Betrieb es, die freie Kapazität ist dann null. Ohne Antwort: unbekannt.
 */
export function productCapacity(
  capacity: CapacityResult | undefined,
  option: WerkOutputOption | undefined,
): ProductCapacity | undefined {
  if (!capacity || !option) return undefined;
  const entry = capacity.products.find(
    ({ product }) => product === option.product,
  );
  return {
    product: option.product,
    name: option.name,
    unit: option.unit,
    produced: entry?.produced ?? 0,
    free: entry?.free ?? 0,
  };
}

/** Einheiten wie im übrigen Planer: Stk./min und m³/min. */
export function werkRateLabel(rate: number, unit: ProductUnit) {
  return `${formatNumber(rate)} ${unit === "m3" ? "m³/min" : "Stk./min"}`;
}

/** Werke ohne Betrieb tragen ihren Status im Namen, damit man sie erkennt. */
export function werkLabel(werk: Pick<Werk, "name" | "status">) {
  return werk.status === "in_betrieb"
    ? werk.name
    : `${werk.name} · ${WERK_STATUS_LABELS[werk.status]}`;
}

/**
 * Warnung, wenn die geplante Menge die freie Kapazität des Produkts übersteigt.
 * Sie verhindert das Planen nicht: Das Werk kann später ausgebaut werden.
 */
export function capacityWarning(
  werkName: string,
  capacity: ProductCapacity | undefined,
  perMinute: number,
) {
  if (!capacity || !(perMinute > 0)) return undefined;
  const free = Math.max(0, capacity.free);
  if (perMinute <= free + 1e-6) return undefined;
  const available =
    free > 0
      ? `nur noch ${werkRateLabel(free, capacity.unit)} frei`
      : "keine freie Kapazität mehr";
  return `Für ${capacity.name} ist ${available}, geplant sind ${werkRateLabel(perMinute, capacity.unit)} aus „${werkName}“. Du kannst trotzdem planen.`;
}
