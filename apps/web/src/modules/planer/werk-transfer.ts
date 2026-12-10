import type { WerkPlanInput, WerkPlanStage } from "@ibso/shared";
import type {
  PlanInput,
  PlanResult,
  ProductionStage,
} from "@ibso/shared/planer";
import { buildingName, recipeName } from "./catalog";
import { stageTitle } from "./stage-card";

/** Der Werke-Server rechnet mit höchstens drei Nachkommastellen pro Menge. */
const round = (value: number, digits = 3) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function sumBy<T>(
  rows: readonly T[],
  key: (row: T) => string,
  value: (row: T) => number,
) {
  const sums = new Map<string, number>();
  for (const row of rows) {
    sums.set(key(row), (sums.get(key(row)) ?? 0) + value(row));
  }
  return sums;
}

/**
 * Stufen-Zusammenfassung für das Werk: je Maschine, Rezept und Takt eine
 * Zeile. Förderstufen tragen den Rohstoff als „Rezept“.
 */
export function werkPlanStages(
  stages: readonly ProductionStage[],
): WerkPlanStage[] {
  const merged = new Map<string, WerkPlanStage>();
  for (const stage of stages) {
    const recipe = stage.kind === "recipe" ? stage.recipeId : stage.itemId;
    const name =
      stage.kind === "recipe" ? recipeName(stage.recipeId) : stageTitle(stage);
    for (const run of stage.runs) {
      const clockPercent = Math.min(
        250,
        Math.max(1, round(run.clock * 100, 2)),
      );
      const count = Math.max(1, Math.round(run.count));
      const key = `${stage.machineId}|${recipe}|${clockPercent}`;
      const existing = merged.get(key);
      if (existing) existing.count += count;
      else {
        merged.set(key, {
          machine: stage.machineId,
          machineName: buildingName(stage.machineId),
          count,
          recipe,
          recipeName: name,
          clockPercent,
        });
      }
    }
  }
  return [...merged.values()];
}

export interface WerkTransferOptions {
  planId: number;
  title: string;
  input: PlanInput;
  result: PlanResult;
  /** Stromerzeugung des Werks: Der Planer plant keine Erzeuger und lässt sie stehen. */
  generationMw?: number;
}

/**
 * Übersetzt eine Berechnung in den Körper von `PUT /api/werke/:id/plan`.
 *
 * - Eingänge: geförderte Rohstoffe und vorhandene Inputs, die der Plan nutzt.
 * - Lieferungen: die genutzten Mengen der Werk-Eingänge des Plans.
 * - Ausgänge: der Ausstoß sowie nicht weiterverwendete Nebenprodukte.
 * - Strom: der höchste Verbrauch der Spanne.
 */
export function buildWerkPlanInput({
  planId,
  title,
  input,
  result,
  generationMw = 0,
}: WerkTransferOptions): WerkPlanInput {
  const allocated = sumBy(
    result.inputAllocations,
    ({ itemId }) => itemId,
    ({ perMinute }) => perMinute,
  );
  const werkTotals = sumBy(
    input.werkInputs ?? [],
    ({ itemId }) => itemId,
    ({ perMinute }) => perMinute,
  );
  const manualTotals = sumBy(
    input.existingInputs,
    ({ itemId }) => itemId,
    ({ perMinute }) => perMinute,
  );
  // Ein Gegenstand kann aus Werken und aus vorhandenen Inputs kommen: Der
  // genutzte Anteil verteilt sich im Verhältnis der angebotenen Mengen.
  const werkShare = (itemId: string) => {
    const werk = werkTotals.get(itemId) ?? 0;
    const total = werk + (manualTotals.get(itemId) ?? 0);
    return total > 0 ? werk / total : 0;
  };

  const deliveries = (input.werkInputs ?? [])
    .map(({ werkId, itemId, perMinute }) => {
      const used = allocated.get(itemId) ?? 0;
      const supplied = werkTotals.get(itemId) ?? 0;
      const usedFromWerke = used * werkShare(itemId);
      return {
        fromWerkId: werkId,
        product: itemId,
        rate: round(supplied > 0 ? (perMinute * usedFromWerke) / supplied : 0),
      };
    })
    .filter(({ rate }) => rate > 0);

  const extracted = new Map<string, number>();
  for (const stage of result.stages) {
    if (stage.kind !== "extraction") continue;
    for (const [itemId, rate] of Object.entries(stage.outputs)) {
      extracted.set(itemId, (extracted.get(itemId) ?? 0) + rate);
    }
  }
  const inputs = new Map(extracted);
  for (const [itemId, used] of allocated) {
    const manual = used * (1 - werkShare(itemId));
    if (manual > 0) inputs.set(itemId, (inputs.get(itemId) ?? 0) + manual);
  }

  const outputs = [
    ...Object.entries(result.delivered).map(([product, rate]) => ({
      product,
      rate: round(rate),
      byproduct: false,
      reserve: 0,
    })),
    // Nebenprodukte zählen nur, soweit sie nach der Weiterverwendung übrig sind.
    ...Object.entries(result.byproducts).map(([product, rate]) => ({
      product,
      rate: round(Math.min(rate, result.surplus[product] ?? 0)),
      byproduct: true,
      reserve: 0,
    })),
  ].filter(({ rate }) => rate > 0);

  return {
    planId,
    title: title.trim().slice(0, 120),
    stages: werkPlanStages(result.stages),
    inputs: [...inputs]
      .map(([product, rate]) => ({ product, rate: round(rate) }))
      .filter(({ rate }) => rate > 0),
    deliveries,
    outputs,
    power: {
      consumptionMw: round(result.powerMw.max, 2),
      generationMw,
    },
  };
}
