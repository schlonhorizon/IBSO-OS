import type {
  CapacityWarning,
  WerkPlanOutput,
  WerkPlanSaved,
} from "@ibso/shared";
import { and, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { isKnownProduct } from "./products.ts";
import { deliveryWarning } from "./recipe.ts";
import { werkDeliveries, werke, werkPositions } from "./schema.ts";
import { findRow, WerkeError } from "./service.ts";

/** Fasst doppelte Produkte einer Liste zusammen und summiert die Mengen. */
function mergeBy<T extends { product: string; rate: number }>(
  items: readonly T[],
  keyOf: (item: T) => string,
  combine: (a: T, b: T) => T,
): T[] {
  const merged = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    const existing = merged.get(key);
    merged.set(key, existing ? combine(existing, item) : item);
  }
  return [...merged.values()];
}

function assertKnownProducts(products: readonly string[]) {
  if (!products.every(isKnownProduct)) {
    throw new WerkeError(
      400,
      "product_unknown",
      "Dieses Produkt gibt es in den Spieldaten nicht.",
    );
  }
}

function assertSuppliers(
  db: AppDatabase,
  werkId: number,
  supplierIds: readonly number[],
) {
  if (supplierIds.includes(werkId)) {
    throw new WerkeError(
      400,
      "self_delivery",
      "Ein Werk kann sich nicht selbst beliefern.",
    );
  }
  if (supplierIds.length === 0) return;
  const found = db
    .select({ id: werke.id })
    .from(werke)
    .where(inArray(werke.id, supplierIds))
    .all();
  if (found.length !== supplierIds.length) {
    throw new WerkeError(
      400,
      "supplier_not_found",
      "Das liefernde Werk existiert nicht.",
    );
  }
}

const now = () => new Date().toISOString();

/**
 * Übernimmt eine Planung: Modus, Zusammenfassung, Strom, Positionen und die
 * Lieferungen, die das Werk bezieht, ändern sich gemeinsam oder gar nicht.
 * Lieferungen anderer Werke, die dieses Werk beliefert, bleiben unberührt.
 */
export function savePlan(
  db: AppDatabase,
  werkId: number,
  input: WerkPlanOutput,
): WerkPlanSaved {
  const row = findRow(db, werkId);
  const inputs = mergeBy(
    input.inputs,
    (item) => item.product,
    (a, b) => ({ ...a, rate: a.rate + b.rate }),
  );
  const deliveries = mergeBy(
    input.deliveries,
    (item) => `${item.fromWerkId}:${item.product}`,
    (a, b) => ({ ...a, rate: a.rate + b.rate }),
  );
  const outputs = mergeBy(
    input.outputs,
    (item) => item.product,
    (a, b) => ({
      ...a,
      rate: a.rate + b.rate,
      reserve: a.reserve + b.reserve,
      byproduct: a.byproduct && b.byproduct,
    }),
  );
  assertKnownProducts([
    ...inputs.map((item) => item.product),
    ...deliveries.map((item) => item.product),
    ...outputs.map((item) => item.product),
  ]);
  assertSuppliers(db, werkId, [
    ...new Set(deliveries.map((item) => item.fromWerkId)),
  ]);

  const previousOutputs = db
    .select({ product: werkPositions.product })
    .from(werkPositions)
    .where(
      and(eq(werkPositions.werkId, werkId), eq(werkPositions.kind, "output")),
    )
    .all()
    .map((entry) => entry.product);
  const syncedAt = now();

  db.transaction((tx) => {
    tx.delete(werkPositions).where(eq(werkPositions.werkId, werkId)).run();
    tx.delete(werkDeliveries).where(eq(werkDeliveries.toWerkId, werkId)).run();
    const positions = [
      ...inputs.map((item) => ({
        werkId,
        kind: "input",
        product: item.product,
        ratePerMin: item.rate,
        byproduct: false,
        reservePerMin: 0,
      })),
      ...outputs.map((item) => ({
        werkId,
        kind: "output",
        product: item.product,
        ratePerMin: item.rate,
        byproduct: item.byproduct,
        reservePerMin: item.reserve,
      })),
    ];
    if (positions.length > 0) tx.insert(werkPositions).values(positions).run();
    if (deliveries.length > 0) {
      tx.insert(werkDeliveries)
        .values(
          deliveries.map((item) => ({
            fromWerkId: item.fromWerkId,
            toWerkId: werkId,
            product: item.product,
            ratePerMin: item.rate,
          })),
        )
        .run();
    }
    tx.update(werke)
      .set({
        recipeMode: "plan",
        planId: input.planId,
        planTitle: input.title,
        planSummary: input.stages,
        planSyncedAt: syncedAt,
        powerConsumptionMw: input.power.consumptionMw,
        powerGenerationMw: input.power.generationMw,
      })
      .where(eq(werke.id, row.id))
      .run();
  });

  return {
    werkId,
    mode: "plan",
    planId: input.planId,
    syncedAt,
    warnings: planWarnings(db, [
      ...[...previousOutputs, ...outputs.map((item) => item.product)].map(
        (product) => ({ fromWerkId: werkId, product }),
      ),
      ...deliveries,
    ]),
  };
}

/**
 * Warnungen wie bei Lieferungen: eigene Ausgänge, die weniger hergeben als
 * zugesagt, und Lieferanten, die durch den neuen Bezug überbucht sind.
 */
function planWarnings(
  db: AppDatabase,
  entries: readonly { fromWerkId: number; product: string }[],
): CapacityWarning[] {
  const warnings: CapacityWarning[] = [];
  const seen = new Set<string>();
  for (const { fromWerkId, product } of entries) {
    const key = `${fromWerkId}:${product}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const warning = deliveryWarning(db, fromWerkId, product);
    if (warning) warnings.push(warning);
  }
  return warnings;
}

/** Löst die Verknüpfung; die zuletzt übernommenen Positionen bleiben stehen. */
export function unlinkPlan(db: AppDatabase, werkId: number) {
  findRow(db, werkId);
  db.update(werke)
    .set({
      recipeMode: "simple",
      planId: null,
      planTitle: null,
      planSummary: null,
      planSyncedAt: null,
    })
    .where(eq(werke.id, werkId))
    .run();
}

/** Wechselt in „Detailplanung“, ohne Planung; die Positionen bleiben bis zur ersten Übernahme. */
export function enablePlanMode(db: AppDatabase, werkId: number) {
  findRow(db, werkId);
  db.update(werke)
    .set({ recipeMode: "plan" })
    .where(eq(werke.id, werkId))
    .run();
}
