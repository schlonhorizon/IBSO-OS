import type { CapacityStatus, SupplyGapReason, WerkStatus } from "@ibso/shared";

/**
 * Reine Kapazitätsberechnung ohne Datenbank und ohne Spieldaten.
 * Mengen sind Stück bzw. m³ pro Minute, Strom ist in MW.
 */

export interface CapacityWerk {
  id: number;
  name: string;
  status: WerkStatus;
  archived: boolean;
  consumptionMw: number;
  generationMw: number;
}

export interface CapacityPosition {
  werkId: number;
  kind: "input" | "output";
  product: string;
  rate: number;
  reserve: number;
}

export interface CapacityDelivery {
  id: number;
  fromWerkId: number;
  toWerkId: number;
  product: string;
  rate: number;
}

export interface CapacityInput {
  werke: readonly CapacityWerk[];
  positions: readonly CapacityPosition[];
  deliveries: readonly CapacityDelivery[];
  /** Geplante und im Bau befindliche Werke mitzählen (Standard: nein). */
  includePlanned: boolean;
}

export interface ProductBalance {
  product: string;
  produced: number;
  planned: number;
  reserve: number;
  free: number;
  status: CapacityStatus;
}

export interface SupplyGap {
  werkId: number;
  missing: {
    fromWerkId: number;
    product: string;
    rate: number;
    reason: SupplyGapReason;
  }[];
}

export interface CapacityOutcome {
  products: ProductBalance[];
  power: { generatedMw: number; consumedMw: number; freeMw: number };
  undersupplied: SupplyGap[];
}

/** Rundet auf vier Nachkommastellen und beseitigt Gleitkomma-Rauschen. */
export function round(value: number) {
  const rounded = Math.round(value * 10_000) / 10_000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function capacityStatus(
  produced: number,
  planned: number,
  reserve: number,
): CapacityStatus {
  if (round(planned - produced) > 0) return "ueberbucht";
  if (round(planned + reserve - produced) > 0) return "reserve";
  return "ok";
}

export function balance(
  product: string,
  produced: number,
  planned: number,
  reserve: number,
): ProductBalance {
  return {
    product,
    produced: round(produced),
    planned: round(planned),
    reserve: round(reserve),
    free: round(produced - planned - reserve),
    status: capacityStatus(produced, planned, reserve),
  };
}

/** Zählt das Werk in der Berechnung mit? Archivierte und stillgelegte nie. */
export function counts(werk: CapacityWerk, includePlanned: boolean) {
  if (werk.archived) return false;
  if (werk.status === "in_betrieb") return true;
  return (
    includePlanned && (werk.status === "geplant" || werk.status === "im_bau")
  );
}

/** Warum liefert das Werk derzeit nichts? `null`, wenn es liefert. */
export function supplyGap(
  werk: CapacityWerk,
  includePlanned: boolean,
): SupplyGapReason | null {
  if (werk.archived) return "archiviert";
  if (werk.status === "stillgelegt") return "stillgelegt";
  return counts(werk, includePlanned) ? null : "nicht_in_betrieb";
}

export function computeCapacity(input: CapacityInput): CapacityOutcome {
  const byId = new Map(input.werke.map((werk) => [werk.id, werk]));
  const active = (id: number) => {
    const werk = byId.get(id);
    return werk !== undefined && counts(werk, input.includePlanned);
  };

  const totals = new Map<
    string,
    { produced: number; planned: number; reserve: number }
  >();
  const totalFor = (product: string) => {
    let entry = totals.get(product);
    if (!entry) {
      entry = { produced: 0, planned: 0, reserve: 0 };
      totals.set(product, entry);
    }
    return entry;
  };

  for (const position of input.positions) {
    if (position.kind !== "output" || !active(position.werkId)) continue;
    const entry = totalFor(position.product);
    entry.produced += position.rate;
    entry.reserve += position.reserve;
  }
  // Eine Lieferung bindet nur dann Kapazität, wenn beide Werke mitzählen.
  for (const delivery of input.deliveries) {
    if (!active(delivery.fromWerkId) || !active(delivery.toWerkId)) continue;
    totalFor(delivery.product).planned += delivery.rate;
  }

  const products = [...totals.entries()]
    .map(([product, entry]) =>
      balance(product, entry.produced, entry.planned, entry.reserve),
    )
    .sort((a, b) => a.product.localeCompare(b.product));

  let generated = 0;
  let consumed = 0;
  for (const werk of input.werke) {
    if (!counts(werk, input.includePlanned)) continue;
    generated += werk.generationMw;
    consumed += werk.consumptionMw;
  }

  const gaps = new Map<number, SupplyGap>();
  for (const delivery of input.deliveries) {
    const recipient = byId.get(delivery.toWerkId);
    const supplier = byId.get(delivery.fromWerkId);
    if (!recipient || !supplier) continue;
    if (!counts(recipient, input.includePlanned)) continue;
    const reason = supplyGap(supplier, input.includePlanned);
    if (reason === null) continue;
    const gap = gaps.get(recipient.id) ?? { werkId: recipient.id, missing: [] };
    gap.missing.push({
      fromWerkId: supplier.id,
      product: delivery.product,
      rate: round(delivery.rate),
      reason,
    });
    gaps.set(recipient.id, gap);
  }

  return {
    products,
    power: {
      generatedMw: round(generated),
      consumedMw: round(consumed),
      freeMw: round(generated - consumed),
    },
    undersupplied: [...gaps.values()].sort((a, b) => a.werkId - b.werkId),
  };
}

/**
 * Bilanz eines einzelnen Ausgangs eines Werks (Nennwerte, ohne Statusfilter):
 * Grundlage für die Verteilung auf der Detailseite und die Warnung beim
 * Speichern einer Lieferung.
 */
export function outputBalance(
  positions: readonly CapacityPosition[],
  deliveries: readonly CapacityDelivery[],
  werkId: number,
  product: string,
): ProductBalance {
  const output = positions.find(
    (position) =>
      position.kind === "output" &&
      position.werkId === werkId &&
      position.product === product,
  );
  const planned = deliveries
    .filter(
      (delivery) =>
        delivery.fromWerkId === werkId && delivery.product === product,
    )
    .reduce((sum, delivery) => sum + delivery.rate, 0);
  return balance(product, output?.rate ?? 0, planned, output?.reserve ?? 0);
}
