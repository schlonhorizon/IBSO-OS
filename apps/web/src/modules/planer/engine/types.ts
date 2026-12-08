/** All throughput values are items or m³ per minute. */
export type Rates = Readonly<Record<string, number>>;

export interface Progress {
  recipeIds: readonly string[];
  buildingIds: readonly string[];
}

export interface MachineModifiers {
  /** 1 = 100 %. A supplied shard count limits this clock. */
  clock?: number;
  powerShards?: number;
  somersloops?: number;
}

export interface ResourceSource {
  extractorId?: string;
  purity?: "impure" | "normal" | "pure";
  /** Maximum number of independent sources. A pressurizer models one connected satellite. */
  count?: number;
}

export interface PlanModifiers {
  machines?: Readonly<Record<string, MachineModifiers>>;
  /** Overrides individual fields by recipe ID or extracted item ID. */
  stages?: Readonly<Record<string, MachineModifiers>>;
  minerTier?: number;
  purity?: ResourceSource["purity"];
  /** When set, limit each item connection per machine. */
  beltTier?: number;
  /** When set, limit each fluid or gas connection per machine. */
  pipeTier?: number;
  sources?: Readonly<Record<string, ResourceSource>>;
}

interface PlanOptions {
  progress: Progress;
  recipeChoices?: Readonly<Record<string, string>>;
  modifiers?: PlanModifiers;
}

export type PlanRequest = PlanOptions &
  (
    | { mode: "targets"; targets: Rates; supplies?: Rates }
    | { mode: "inputs"; itemId: string; inputs: Rates }
  );

export interface PowerRange {
  min: number;
  max: number;
}

export interface MachineRun {
  count: number;
  clock: number;
  /** Duty cycle at the minimum clock when the required rate is smaller. */
  utilization: number;
  powerShardsEach: number;
  somersloopsEach: number;
}

interface StageRun {
  machineId: string;
  machineCount: number;
  runs: MachineRun[];
  inputs: Rates;
  outputs: Rates;
  powerMw: PowerRange;
}

export type ProductionStage = StageRun &
  (
    | { kind: "recipe"; recipeId: string }
    | { kind: "extraction"; itemId: string; extractorId: string }
  );

export interface TransportBottleneck {
  stageId: string;
  itemId: string;
  direction: "input" | "output";
  kind: "belt" | "pipe";
  tier: number;
  /** Rate at the requested clock with the available Power Shards, per machine. */
  requiredPerMinute: number;
  capacityPerMinute: number;
}

export type MissingUnlock =
  | { kind: "recipe"; itemId: string; recipeId: string }
  | {
      kind: "building";
      buildingId: string;
      itemId?: string;
      recipeId?: string;
    };

export interface PlanResult {
  status: "complete" | "partial" | "unbounded";
  stages: ProductionStage[];
  delivered: Rates;
  /** External supplies used plus extraction, after reuse of byproducts. */
  rawMaterials: Rates;
  /** Gross output from secondary recipe products. */
  byproducts: Rates;
  surplus: Rates;
  shortfall: Rates;
  unusedInputs: Rates;
  powerMw: PowerRange;
  powerShards: number;
  somersloops: number;
  bottlenecks: TransportBottleneck[];
  missingUnlocks: MissingUnlock[];
}

export type PlanUnlock = { recipeId: string } | { schematicId: string };
