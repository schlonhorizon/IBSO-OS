import {
  type CapacityStatus,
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
  /** Nennproduktion in Stück bzw. m³ pro Minute. */
  rate: number;
  /** Noch nicht zugesagte Menge ohne Reserve. */
  free: number;
  status: CapacityStatus;
  byproduct: boolean;
}

/** Nur die Ausgänge des gewählten Werks, nie Eingänge oder Produkte anderer Werke. */
export function werkOutputOptions(recipe: WerkRecipe): WerkOutputOption[] {
  return recipe.outputs.map((output) => ({
    product: output.product,
    name: output.productName,
    unit: output.unit,
    rate: output.rate,
    free: output.free,
    status: output.status,
    byproduct: output.byproduct,
  }));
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
 * Warnung, wenn die geplante Menge die freie Kapazität übersteigt. Sie
 * verhindert das Planen nicht: Das Werk kann später ausgebaut werden.
 */
export function capacityWarning(
  werkName: string,
  option: WerkOutputOption | undefined,
  perMinute: number,
) {
  if (!option || !(perMinute > 0)) return undefined;
  const free = Math.max(0, option.free);
  if (perMinute <= free + 1e-6) return undefined;
  const available =
    free > 0
      ? `nur noch ${werkRateLabel(free, option.unit)} frei`
      : "keine freie Kapazität mehr";
  return `Das Werk „${werkName}“ hat für ${option.name} ${available}, geplant sind ${werkRateLabel(perMinute, option.unit)}. Du kannst trotzdem planen.`;
}
