import {
  type CapacityResult,
  type CapacityWarning,
  PRODUCT_UNIT_LABELS,
  type WerkDeliveryInput,
  type WerkPositionOutput,
  type WerkPositionUpdateOutput,
  type WerkPowerInput,
  type WerkRecipe,
  type WerkRef,
  type WerkStatus,
  werkStatusSchema,
} from "@ibso/shared";
import { and, asc, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import {
  type CapacityDelivery,
  type CapacityPosition,
  type CapacityWerk,
  computeCapacity,
  counts,
  outputBalance,
  round,
  supplyGap,
} from "./capacity.ts";
import { assertSimpleMode, readPlan, toRecipeMode } from "./mode.ts";
import { isKnownProduct, productInfo } from "./products.ts";
import { werkDeliveries, werke, werkPositions } from "./schema.ts";
import { findRow, WerkeError } from "./service.ts";

type PositionRow = typeof werkPositions.$inferSelect;
type DeliveryRow = typeof werkDeliveries.$inferSelect;

function toStatus(value: string): WerkStatus {
  const parsed = werkStatusSchema.safeParse(value);
  return parsed.success ? parsed.data : "geplant";
}

function loadWerke(db: AppDatabase): CapacityWerk[] {
  return db
    .select()
    .from(werke)
    .orderBy(asc(werke.name), asc(werke.id))
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      status: toStatus(row.status),
      archived: row.archivedAt !== null,
      consumptionMw: row.powerConsumptionMw,
      generationMw: row.powerGenerationMw,
    }));
}

function toPosition(row: PositionRow): CapacityPosition {
  return {
    werkId: row.werkId,
    kind: row.kind === "output" ? "output" : "input",
    product: row.product,
    rate: row.ratePerMin,
    reserve: row.reservePerMin,
  };
}

function toDelivery(row: DeliveryRow): CapacityDelivery {
  return {
    id: row.id,
    fromWerkId: row.fromWerkId,
    toWerkId: row.toWerkId,
    product: row.product,
    rate: row.ratePerMin,
  };
}

function refOf(werk: CapacityWerk): WerkRef {
  return {
    id: werk.id,
    name: werk.name,
    status: werk.status,
    archived: werk.archived,
  };
}

export function getCapacity(
  db: AppDatabase,
  includePlanned: boolean,
): CapacityResult {
  const werkList = loadWerke(db);
  const byId = new Map(werkList.map((werk) => [werk.id, werk]));
  const positions = db.select().from(werkPositions).all().map(toPosition);
  const deliveryList = db.select().from(werkDeliveries).all().map(toDelivery);
  const outcome = computeCapacity({
    werke: werkList,
    positions,
    deliveries: deliveryList,
    includePlanned,
  });
  const active = (id: number) => {
    const werk = byId.get(id);
    return werk !== undefined && counts(werk, includePlanned);
  };
  const ref = (id: number) => {
    const werk = byId.get(id);
    if (!werk) throw new Error(`Werk ${id} fehlt.`);
    return refOf(werk);
  };
  return {
    includePlanned,
    products: outcome.products
      .map((entry) => ({
        ...productInfo(entry.product),
        ...entry,
        producers: positions
          .filter(
            (position) =>
              position.kind === "output" &&
              position.product === entry.product &&
              active(position.werkId),
          )
          .map((position) => ({
            werk: ref(position.werkId),
            rate: round(position.rate),
            reserve: round(position.reserve),
          }))
          .sort((a, b) => a.werk.name.localeCompare(b.werk.name, "de")),
        deliveries: deliveryList
          .filter(
            (delivery) =>
              delivery.product === entry.product &&
              active(delivery.fromWerkId) &&
              active(delivery.toWerkId),
          )
          .map((delivery) => ({
            from: ref(delivery.fromWerkId),
            to: ref(delivery.toWerkId),
            rate: round(delivery.rate),
          }))
          .sort(
            (a, b) =>
              a.from.name.localeCompare(b.from.name, "de") ||
              a.to.name.localeCompare(b.to.name, "de"),
          ),
      }))
      .sort((a, b) => a.productName.localeCompare(b.productName, "de")),
    power: outcome.power,
    undersupplied: outcome.undersupplied.map((gap) => ({
      werk: ref(gap.werkId),
      missing: gap.missing.map(({ fromWerkId, ...rest }) => ({
        ...productInfo(rest.product),
        from: ref(fromWerkId),
        rate: rest.rate,
        reason: rest.reason,
      })),
    })),
  };
}

export function getRecipe(db: AppDatabase, werkId: number): WerkRecipe {
  const row = findRow(db, werkId);
  const werkList = loadWerke(db);
  const byId = new Map(werkList.map((werk) => [werk.id, werk]));
  const positionRows = db
    .select()
    .from(werkPositions)
    .where(eq(werkPositions.werkId, werkId))
    .orderBy(asc(werkPositions.id))
    .all();
  const positions = positionRows.map(toPosition);
  const deliveries = db
    .select()
    .from(werkDeliveries)
    .orderBy(asc(werkDeliveries.id))
    .all();
  const ref = (id: number) => {
    const werk = byId.get(id);
    if (!werk) throw new Error(`Werk ${id} fehlt.`);
    return refOf(werk);
  };

  const outgoing = deliveries.filter((entry) => entry.fromWerkId === werkId);
  const outputs = positionRows
    .filter((entry) => entry.kind === "output")
    .map((entry) => {
      const bilanz = outputBalance(
        positions,
        outgoing.map(toDelivery),
        werkId,
        entry.product,
      );
      return {
        id: entry.id,
        ...productInfo(entry.product),
        rate: round(entry.ratePerMin),
        byproduct: entry.byproduct,
        reserve: round(entry.reservePerMin),
        planned: bilanz.planned,
        free: bilanz.free,
        status: bilanz.status,
        deliveries: outgoing
          .filter((delivery) => delivery.product === entry.product)
          .map((delivery) => ({
            id: delivery.id,
            to: ref(delivery.toWerkId),
            rate: round(delivery.ratePerMin),
          })),
      };
    });
  const producedProducts = new Set(outputs.map((entry) => entry.product));

  return {
    werkId,
    mode: toRecipeMode(row.recipeMode),
    plan: readPlan(row),
    power: {
      consumptionMw: round(row.powerConsumptionMw),
      generationMw: round(row.powerGenerationMw),
    },
    inputs: positionRows
      .filter((entry) => entry.kind === "input")
      .map((entry) => ({
        id: entry.id,
        ...productInfo(entry.product),
        rate: round(entry.ratePerMin),
      })),
    deliveries: deliveries
      .filter((entry) => entry.toWerkId === werkId)
      .map((entry) => {
        const supplier = byId.get(entry.fromWerkId);
        return {
          id: entry.id,
          from: ref(entry.fromWerkId),
          ...productInfo(entry.product),
          rate: round(entry.ratePerMin),
          // Die Detailseite zeigt Nennwerte: nur Stilllegung und Archiv zählen.
          gap: supplier ? supplyGap(supplier, true) : null,
        };
      }),
    outputs,
    orphanDeliveries: outgoing
      .filter((entry) => !producedProducts.has(entry.product))
      .map((entry) => ({
        id: entry.id,
        ...productInfo(entry.product),
        to: ref(entry.toWerkId),
        rate: round(entry.ratePerMin),
      })),
  };
}

function assertProduct(product: string) {
  if (!isKnownProduct(product)) {
    throw new WerkeError(
      400,
      "product_unknown",
      "Dieses Produkt gibt es in den Spieldaten nicht.",
    );
  }
}

function positionFields(input: {
  kind: "input" | "output";
  byproduct: boolean;
  reserve: number;
}) {
  return input.kind === "output"
    ? { byproduct: input.byproduct, reservePerMin: input.reserve }
    : { byproduct: false, reservePerMin: 0 };
}

function assertPositionFree(
  db: AppDatabase,
  werkId: number,
  kind: string,
  product: string,
  exceptId?: number,
) {
  const existing = db
    .select({ id: werkPositions.id })
    .from(werkPositions)
    .where(
      and(
        eq(werkPositions.werkId, werkId),
        eq(werkPositions.kind, kind),
        eq(werkPositions.product, product),
      ),
    )
    .get();
  if (existing && existing.id !== exceptId) {
    throw new WerkeError(
      409,
      "position_exists",
      kind === "output"
        ? "Dieses Produkt steht schon bei den Ausgängen."
        : "Dieses Produkt steht schon bei den Eingängen.",
    );
  }
}

export function addPosition(
  db: AppDatabase,
  werkId: number,
  input: WerkPositionOutput,
) {
  assertSimpleMode(findRow(db, werkId));
  assertProduct(input.product);
  assertPositionFree(db, werkId, input.kind, input.product);
  return db
    .insert(werkPositions)
    .values({
      werkId,
      kind: input.kind,
      product: input.product,
      ratePerMin: input.rate,
      ...positionFields(input),
    })
    .returning()
    .get();
}

function findPosition(db: AppDatabase, werkId: number, id: number) {
  const row = db
    .select()
    .from(werkPositions)
    .where(and(eq(werkPositions.id, id), eq(werkPositions.werkId, werkId)))
    .get();
  if (!row) {
    throw new WerkeError(
      404,
      "position_not_found",
      "Rezept-Position nicht gefunden.",
    );
  }
  return row;
}

export function updatePosition(
  db: AppDatabase,
  werkId: number,
  id: number,
  input: WerkPositionUpdateOutput,
) {
  assertSimpleMode(findRow(db, werkId));
  const existing = findPosition(db, werkId, id);
  const kind = existing.kind === "output" ? "output" : "input";
  assertProduct(input.product);
  assertPositionFree(db, werkId, kind, input.product, id);
  return db
    .update(werkPositions)
    .set({
      product: input.product,
      ratePerMin: input.rate,
      ...positionFields({ kind, ...input }),
    })
    .where(eq(werkPositions.id, id))
    .returning()
    .get();
}

export function deletePosition(db: AppDatabase, werkId: number, id: number) {
  assertSimpleMode(findRow(db, werkId));
  findPosition(db, werkId, id);
  db.delete(werkPositions).where(eq(werkPositions.id, id)).run();
}

export function setPower(
  db: AppDatabase,
  werkId: number,
  input: WerkPowerInput,
) {
  assertSimpleMode(findRow(db, werkId));
  db.update(werke)
    .set({
      powerConsumptionMw: input.consumptionMw,
      powerGenerationMw: input.generationMw,
    })
    .where(eq(werke.id, werkId))
    .run();
}

function findDelivery(db: AppDatabase, toWerkId: number, id: number) {
  const row = db
    .select()
    .from(werkDeliveries)
    .where(
      and(eq(werkDeliveries.id, id), eq(werkDeliveries.toWerkId, toWerkId)),
    )
    .get();
  if (!row) {
    throw new WerkeError(
      404,
      "delivery_not_found",
      "Lieferung nicht gefunden.",
    );
  }
  return row;
}

function assertDelivery(
  db: AppDatabase,
  toWerkId: number,
  input: { fromWerkId: number; product: string },
  exceptId?: number,
) {
  if (input.fromWerkId === toWerkId) {
    throw new WerkeError(
      400,
      "self_delivery",
      "Ein Werk kann sich nicht selbst beliefern.",
    );
  }
  const supplier = db
    .select({ id: werke.id })
    .from(werke)
    .where(eq(werke.id, input.fromWerkId))
    .get();
  if (!supplier) {
    throw new WerkeError(
      400,
      "supplier_not_found",
      "Das liefernde Werk existiert nicht.",
    );
  }
  assertProduct(input.product);
  const duplicate = db
    .select({ id: werkDeliveries.id })
    .from(werkDeliveries)
    .where(
      and(
        eq(werkDeliveries.fromWerkId, input.fromWerkId),
        eq(werkDeliveries.toWerkId, toWerkId),
        eq(werkDeliveries.product, input.product),
      ),
    )
    .get();
  if (duplicate && duplicate.id !== exceptId) {
    throw new WerkeError(
      409,
      "delivery_exists",
      "Diese Lieferung gibt es schon. Bitte die Menge der bestehenden ändern.",
    );
  }
}

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

/** Warnung für den Ausgang des Lieferanten, `null` wenn alles in Ordnung ist. */
export function deliveryWarning(
  db: AppDatabase,
  fromWerkId: number,
  product: string,
): CapacityWarning | null {
  const positions = db
    .select()
    .from(werkPositions)
    .where(eq(werkPositions.werkId, fromWerkId))
    .all()
    .map(toPosition);
  const deliveries = db
    .select()
    .from(werkDeliveries)
    .where(eq(werkDeliveries.fromWerkId, fromWerkId))
    .all()
    .map(toDelivery);
  const entry = outputBalance(positions, deliveries, fromWerkId, product);
  if (entry.status === "ok") return null;
  const supplier = findRow(db, fromWerkId).name;
  const info = productInfo(product);
  const unit = PRODUCT_UNIT_LABELS[info.unit];
  const amount = (value: number) => `${number.format(value)} ${unit}`;
  if (entry.status === "ueberbucht") {
    return {
      status: "ueberbucht",
      message: `Überbucht: „${supplier}“ hat ${amount(entry.planned)} ${info.productName} zugesagt, erzeugt aber nur ${amount(entry.produced)}.`,
    };
  }
  return {
    status: "reserve",
    message: `Die Reserve wird angegriffen: „${supplier}“ hat ${amount(entry.planned)} von ${amount(entry.produced)} ${info.productName} zugesagt, ${amount(entry.reserve)} sind als Reserve vorgesehen.`,
  };
}

export function addDelivery(
  db: AppDatabase,
  toWerkId: number,
  input: WerkDeliveryInput,
) {
  assertSimpleMode(findRow(db, toWerkId));
  assertDelivery(db, toWerkId, input);
  const row = db
    .insert(werkDeliveries)
    .values({
      fromWerkId: input.fromWerkId,
      toWerkId,
      product: input.product,
      ratePerMin: input.rate,
    })
    .returning()
    .get();
  return { row, warning: deliveryWarning(db, row.fromWerkId, row.product) };
}

export function updateDelivery(
  db: AppDatabase,
  toWerkId: number,
  id: number,
  input: WerkDeliveryInput,
) {
  assertSimpleMode(findRow(db, toWerkId));
  findDelivery(db, toWerkId, id);
  assertDelivery(db, toWerkId, input, id);
  const row = db
    .update(werkDeliveries)
    .set({
      fromWerkId: input.fromWerkId,
      product: input.product,
      ratePerMin: input.rate,
    })
    .where(eq(werkDeliveries.id, id))
    .returning()
    .get();
  return { row, warning: deliveryWarning(db, row.fromWerkId, row.product) };
}

export function deleteDelivery(db: AppDatabase, toWerkId: number, id: number) {
  assertSimpleMode(findRow(db, toWerkId));
  findDelivery(db, toWerkId, id);
  db.delete(werkDeliveries).where(eq(werkDeliveries.id, id)).run();
}
