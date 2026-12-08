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

export type ResourcePurity = "impure" | "normal" | "pure";

export interface ExtractionSource {
  itemId: string;
  extractorId: string;
  purity: ResourcePurity;
  clock: number;
  count: number;
  /** Number of satellites of the selected purity per pressurizer. Defaults to four. */
  satellitesPerWell?: number;
}

export interface ResourceSource {
  extractorId?: string;
  purity?: ResourcePurity;
  /** Maximum number of independent sources, or pressurized wells for fracking. */
  count?: number;
  /** Fracking satellites by purity, per well. Defaults to four of the selected purity. */
  satellitesPerWell?: WellSatellites;
}

export type WellSatellites = Readonly<Partial<Record<ResourcePurity, number>>>;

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
  /** An explicit list, including an empty one, limits extraction in either mode. */
  sources?: readonly ExtractionSource[];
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

export type StageIdentity =
  | { kind: "recipe"; recipeId: string }
  | {
      kind: "extraction";
      itemId: string;
      extractorId: string;
      sourceIndex?: number;
      satellitesPerWell?: WellSatellites;
    };

export type ProductionStage = StageRun & StageIdentity;

export interface InputAllocation {
  itemId: string;
  perMinute: number;
  /** Omitted when the input is delivered directly as a target. */
  recipeId?: string;
}

export interface TransportBottleneck {
  stageId: string;
  sourceIndex?: number;
  itemId: string;
  direction: "input" | "output";
  kind: "belt" | "pipe";
  tier: number;
  /** Rate per connection at the requested clock with the available Power Shards. */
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
  inputAllocations: InputAllocation[];
  missingMaterials: Rates;
  /** Maximum simultaneous output at the requested ratios, if finite. */
  maximumOutput?: Rates;
  /** Absent external inputs needed to start producing in input mode. */
  missingInputs: string[];
  powerMw: PowerRange;
  powerShards: number;
  somersloops: number;
  bottlenecks: TransportBottleneck[];
  missingUnlocks: MissingUnlock[];
}

export type PlanUnlock = { recipeId: string } | { schematicId: string };

export interface PlanComparison {
  before: PlanResult;
  after: PlanResult;
  /** Numeric changes are after minus before. */
  delta: {
    status: { before: PlanResult["status"]; after: PlanResult["status"] };
    delivered: Rates;
    rawMaterials: Rates;
    powerMw: PowerRange;
    machineCount: number;
  };
}
