import fs from "node:fs";
import path from "node:path";
import {
  type BuildableSubsystemSpecialProperties,
  DataBlob,
  FSaveObjectVersionData,
  HierarchyVersion,
  isBuildableSubsystemSpecialProperties,
  isSaveEntity,
  LevelToDestroyedActorsMap,
  ObjectReference,
  ObjectReferencesList,
  Parser,
  type PropertiesMap,
  SatisfactorySaveHeader,
  SaveBodyValidation,
  SaveCustomVersion,
  type SaveEntity,
  type SaveObject,
  SaveReader,
  TOCBlob,
  type Transform,
  type vec3,
} from "@etothepii/satisfactory-file-parser";
import { SaveStatistics } from "./statistics.ts";

type ParseMode = "stream" | "full";

interface MemorySnapshotMb {
  rss: number;
  heapTotal: number;
  heapUsed: number;
  external: number;
  arrayBuffers: number;
}

interface Vec3Rounded {
  x: number;
  y: number;
  z: number;
}

interface BuildingSample {
  type: string;
  typePath: string;
  translationCm: Vec3Rounded;
  translationM: Vec3Rounded;
  yawDeg: number;
  recipe?: string;
}

interface SplinePointSample {
  localCm: Vec3Rounded;
  worldCm: Vec3Rounded;
  arriveTangentCm: Vec3Rounded;
  leaveTangentCm: Vec3Rounded;
}

interface ConveyorBeltSample {
  type: string;
  typePath: string;
  translationCm: Vec3Rounded;
  translationM: Vec3Rounded;
  splinePointCount: number;
  splinePoints: SplinePointSample[];
}

interface BuildingTypeCount {
  type: string;
  count: number;
  entityCount: number;
  lightweightCount: number;
}

const BATCH_SIZE = 1000;
const MAX_BUILDING_SAMPLES = 10;
const MAX_LIGHTWEIGHT_SAMPLES = 10;
const MAX_BELT_SAMPLES = 10;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function toMb(bytes: number): number {
  return Math.round((bytes / (1024 * 1024)) * 10) / 10;
}

function getMemoryMb(): MemorySnapshotMb {
  const usage = process.memoryUsage();
  return {
    rss: toMb(usage.rss),
    heapTotal: toMb(usage.heapTotal),
    heapUsed: toMb(usage.heapUsed),
    external: toMb(usage.external),
    arrayBuffers: toMb(usage.arrayBuffers),
  };
}

function roundVec3(v: vec3, scale = 1): Vec3Rounded {
  return {
    x: round2(v.x * scale),
    y: round2(v.y * scale),
    z: round2(v.z * scale),
  };
}

function quaternionToYawDeg(q: Transform["rotation"]): number {
  const sinyCosp = 2 * (q.w * q.z + q.x * q.y);
  const cosyCosp = 1 - 2 * (q.y * q.y + q.z * q.z);
  return round2((Math.atan2(sinyCosp, cosyCosp) * 180) / Math.PI);
}

function shortTypeName(typePath: string): string {
  const dotIdx = typePath.lastIndexOf(".");
  return dotIdx >= 0 ? typePath.slice(dotIdx + 1) : typePath;
}

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${hrs}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
}

function parseSaveDateTimeIso(saveDateTime: string): string | null {
  const ms = Number(saveDateTime);
  if (!Number.isFinite(ms) || ms <= 0) {
    return null;
  }
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function parseGamePhaseNumber(pathName: string | null): number | null {
  if (!pathName) return null;
  const match = /GP_Project_Assembly_Phase_(\d+)/.exec(pathName);
  return match ? Number(match[1]) : null;
}

function deriveAvailableTierFromGamePhase(
  currentPhase: number | null,
  hasCompletedOnboarding: boolean,
): number {
  if (currentPhase !== null) {
    if (currentPhase >= 4) return 9;
    if (currentPhase === 3) return 8;
    if (currentPhase === 2) return 6;
    if (currentPhase === 1) return 4;
  }
  return hasCompletedOnboarding ? 2 : 0;
}

function isFsErrorCode(error: unknown, codes: readonly string[]): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    codes.includes(error.code)
  );
}

function assertOutputDoesNotOverwriteInput(
  resolvedSavePath: string,
  resolvedOutPath: string,
): void {
  const inputRealPath = fs.realpathSync(resolvedSavePath);
  const inputStat = fs.statSync(resolvedSavePath, { bigint: true });

  if (
    resolvedOutPath === resolvedSavePath ||
    resolvedOutPath === inputRealPath
  ) {
    throw new Error(
      `Ausgabepfad darf nicht mit der Eingabedatei identisch sein: ${resolvedOutPath}`,
    );
  }

  try {
    const outRealPath = fs.realpathSync(resolvedOutPath);
    const outStat = fs.statSync(resolvedOutPath, { bigint: true });
    if (
      outRealPath === inputRealPath ||
      (outStat.dev === inputStat.dev && outStat.ino === inputStat.ino)
    ) {
      throw new Error(
        `Ausgabepfad verweist auf dieselbe Datei wie die Eingabedatei und würde den Spielstand überschreiben: ${resolvedOutPath}`,
      );
    }
    return;
  } catch (error) {
    if (!isFsErrorCode(error, ["ENOENT", "ENOTDIR"])) {
      throw error;
    }
  }

  const outDir = path.dirname(resolvedOutPath);
  try {
    const realOutDir = fs.realpathSync(outDir);
    if (
      path.join(realOutDir, path.basename(resolvedOutPath)) === inputRealPath
    ) {
      throw new Error(
        `Ausgabepfad darf nicht mit der Eingabedatei identisch sein: ${resolvedOutPath}`,
      );
    }
  } catch (dirError) {
    if (!isFsErrorCode(dirError, ["ENOENT", "ENOTDIR"])) {
      throw dirError;
    }
  }
}

function getObjectRefArray(props: PropertiesMap, key: string): string[] {
  const prop = props[key];
  if (prop?.type !== "ArrayProperty" || !Array.isArray(prop.values)) {
    return [];
  }
  const result: string[] = [];
  for (const item of prop.values) {
    if (
      item &&
      typeof item === "object" &&
      "pathName" in item &&
      typeof item.pathName === "string"
    ) {
      result.push(item.pathName);
    }
  }
  return result;
}

function getObjectRefPath(props: PropertiesMap, key: string): string | null {
  const prop = props[key];
  if (
    prop &&
    prop.type === "ObjectProperty" &&
    prop.value &&
    typeof prop.value.pathName === "string"
  ) {
    return prop.value.pathName;
  }
  return null;
}

function getBoolProp(props: PropertiesMap, key: string): boolean | null {
  const prop = props[key];
  if (prop?.type !== "BoolProperty") {
    return null;
  }
  // Workaround für Bug in @etothepii/satisfactory-file-parser@4.1.2:
  // Bei UE5-CompletePropertyTags prüft BoolProperty.Parse `(tag.flags & 0x10) === 1`
  // statt `!== 0`, sodass `prop.value` immer `false` ist. Bit 0x10 in `flags` trägt den wahren Wert.
  if (typeof prop.flags === "number" && (prop.flags & 0x10) === 0x10) {
    return true;
  }
  return typeof prop.value === "boolean" ? prop.value : null;
}

function isLightweightTombstone(transform: Transform): boolean {
  const { translation: t, scale3d: s } = transform;
  return (
    (t.x === 0 && t.y === 0 && t.z === -100000) ||
    (s.x === 0 && s.y === 0 && s.z === 0)
  );
}

function extractSplinePoints(
  entity: SaveEntity,
): { count: number; points: SplinePointSample[] } | null {
  const splineProp = entity.properties.mSplineData;
  if (
    splineProp?.type !== "ArrayProperty" ||
    !Array.isArray(splineProp.values) ||
    splineProp.values.length === 0
  ) {
    return null;
  }
  const origin = entity.transform.translation;
  const points: SplinePointSample[] = [];
  for (const rawPoint of splineProp.values) {
    if (
      !rawPoint ||
      typeof rawPoint !== "object" ||
      !("properties" in rawPoint) ||
      !rawPoint.properties
    ) {
      continue;
    }
    const ptProps = rawPoint.properties as PropertiesMap;
    const loc =
      ptProps.Location?.type === "StructProperty"
        ? (ptProps.Location.value as vec3)
        : { x: 0, y: 0, z: 0 };
    const arrive =
      ptProps.ArriveTangent?.type === "StructProperty"
        ? (ptProps.ArriveTangent.value as vec3)
        : { x: 0, y: 0, z: 0 };
    const leave =
      ptProps.LeaveTangent?.type === "StructProperty"
        ? (ptProps.LeaveTangent.value as vec3)
        : { x: 0, y: 0, z: 0 };

    points.push({
      localCm: roundVec3(loc),
      worldCm: roundVec3({
        x: origin.x + loc.x,
        y: origin.y + loc.y,
        z: origin.z + loc.z,
      }),
      arriveTangentCm: roundVec3(arrive),
      leaveTangentCm: roundVec3(leave),
    });
  }
  return { count: splineProp.values.length, points };
}

class SaveProbeAccumulator {
  statistics?: SaveStatistics;
  totalObjects = 0;
  totalLevels = 0;
  playerStateCount = 0;
  cachedPlayerCount = 0;

  currentGamePhasePath: string | null = null;
  targetGamePhasePath: string | null = null;
  isSpaceElevatorBuilt: boolean | null = null;

  purchasedSchematics: string[] = [];
  unlockedResearchTrees: string[] = [];
  unclaimedHardDrivesCount = 0;
  availableRecipes: string[] = [];

  unlockFlags: Record<string, boolean | null> = {};

  entityCounts = new Map<string, number>();
  lightweightCounts = new Map<string, number>();
  totalRegularBuildables = 0;
  totalLightweightBuildables = 0;
  skippedLightweightTombstones = 0;

  buildingSamples: BuildingSample[] = [];
  lightweightSamples: BuildingSample[] = [];
  conveyorBeltSamples: ConveyorBeltSample[] = [];

  bounds = {
    minX: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
    minZ: Number.POSITIVE_INFINITY,
    maxZ: Number.NEGATIVE_INFINITY,
  };
  maxZBuildingType: string | null = null;

  private updateBounds(translation: vec3, typeName: string): void {
    if (translation.x < this.bounds.minX) this.bounds.minX = translation.x;
    if (translation.x > this.bounds.maxX) this.bounds.maxX = translation.x;
    if (translation.y < this.bounds.minY) this.bounds.minY = translation.y;
    if (translation.y > this.bounds.maxY) this.bounds.maxY = translation.y;
    if (translation.z < this.bounds.minZ) this.bounds.minZ = translation.z;
    if (translation.z > this.bounds.maxZ) {
      this.bounds.maxZ = translation.z;
      this.maxZBuildingType = typeName;
    }
  }

  private processLightweightSubsystem(
    sp: BuildableSubsystemSpecialProperties,
  ): void {
    this.statistics?.processLightweight(sp, isLightweightTombstone);
    for (const entry of sp.buildables) {
      const typePath = entry.typeReference.pathName;
      const shortName = shortTypeName(typePath);
      let activeCount = 0;

      for (const instance of entry.instances) {
        if (isLightweightTombstone(instance.transform)) {
          this.skippedLightweightTombstones += 1;
          continue;
        }
        activeCount += 1;
        this.updateBounds(instance.transform.translation, shortName);
        if (
          this.lightweightSamples.length < MAX_LIGHTWEIGHT_SAMPLES &&
          !this.lightweightSamples.some((s) => s.type === shortName)
        ) {
          this.lightweightSamples.push({
            type: shortName,
            typePath,
            translationCm: roundVec3(instance.transform.translation),
            translationM: roundVec3(instance.transform.translation, 0.01),
            yawDeg: quaternionToYawDeg(instance.transform.rotation),
          });
        }
      }

      if (activeCount > 0) {
        this.totalLightweightBuildables += activeCount;
        this.lightweightCounts.set(
          shortName,
          (this.lightweightCounts.get(shortName) ?? 0) + activeCount,
        );
      }
    }
  }

  processObject(obj: SaveObject): void {
    this.statistics?.processObject(obj);
    this.totalObjects += 1;
    const tp = obj.typePath ?? "";
    const props = obj.properties ?? {};

    if (
      tp === "/Game/FactoryGame/-Shared/Blueprint/BP_GameState.BP_GameState_C"
    ) {
      const cache = props.mPlayerInfoCache;
      this.cachedPlayerCount =
        cache?.type === "ArrayProperty" && Array.isArray(cache.values)
          ? cache.values.length
          : 0;
      this.isSpaceElevatorBuilt = getBoolProp(props, "mIsSpaceElevatorBuilt");
      return;
    }

    if (
      tp ===
      "/Game/FactoryGame/Character/Player/BP_PlayerState.BP_PlayerState_C"
    ) {
      this.playerStateCount += 1;
      return;
    }

    if (
      tp ===
      "/Game/FactoryGame/Schematics/Progression/BP_GamePhaseManager.BP_GamePhaseManager_C"
    ) {
      this.currentGamePhasePath = getObjectRefPath(props, "mCurrentGamePhase");
      this.targetGamePhasePath = getObjectRefPath(props, "mTargetGamePhase");
      return;
    }

    if (
      tp ===
      "/Game/FactoryGame/Schematics/Progression/BP_SchematicManager.BP_SchematicManager_C"
    ) {
      this.purchasedSchematics = getObjectRefArray(
        props,
        "mPurchasedSchematics",
      );
      return;
    }

    if (
      tp ===
      "/Game/FactoryGame/Recipes/Research/BP_ResearchManager.BP_ResearchManager_C"
    ) {
      this.unlockedResearchTrees = getObjectRefArray(
        props,
        "mUnlockedResearchTrees",
      );
      const unclaimed = props.mUnclaimedHardDriveData;
      if (
        unclaimed &&
        unclaimed.type === "ArrayProperty" &&
        Array.isArray(unclaimed.values)
      ) {
        this.unclaimedHardDrivesCount = unclaimed.values.length;
      }
      return;
    }

    if (tp === "/Script/FactoryGame.FGRecipeManager") {
      this.availableRecipes = getObjectRefArray(props, "mAvailableRecipes");
      return;
    }

    if (
      tp === "/Game/FactoryGame/Unlocks/BP_UnlockSubsystem.BP_UnlockSubsystem_C"
    ) {
      this.unlockFlags = {
        map: getBoolProp(props, "mIsMapUnlocked"),
        buildingEfficiency: getBoolProp(props, "mIsBuildingEfficiencyUnlocked"),
        buildingOverclock: getBoolProp(props, "mIsBuildingOverclockUnlocked"),
        blueprints: getBoolProp(props, "mIsBlueprintsUnlocked"),
        customizer: getBoolProp(props, "mIsCustomizerUnlocked"),
      };
      return;
    }

    if (
      tp === "/Script/FactoryGame.FGLightweightBuildableSubsystem" &&
      isBuildableSubsystemSpecialProperties(obj.specialProperties)
    ) {
      this.processLightweightSubsystem(obj.specialProperties);
      return;
    }

    if (
      isSaveEntity(obj) &&
      (tp.includes("/Buildable/") || tp.includes("/Build_")) &&
      !tp.endsWith(".BP_ProjectAssembly_C")
    ) {
      const entity = obj;
      const shortName = shortTypeName(tp);
      this.totalRegularBuildables += 1;
      this.entityCounts.set(
        shortName,
        (this.entityCounts.get(shortName) ?? 0) + 1,
      );
      this.updateBounds(entity.transform.translation, shortName);

      if (
        this.buildingSamples.length < MAX_BUILDING_SAMPLES &&
        /Smelter|Constructor|Assembler|Manufacturer|Foundry|Refinery|Generator|Miner|Storage|SpaceElevator|Hub/i.test(
          shortName,
        ) &&
        !this.buildingSamples.some((s) => s.type === shortName)
      ) {
        const recipePath = getObjectRefPath(props, "mCurrentRecipe");
        this.buildingSamples.push({
          type: shortName,
          typePath: tp,
          translationCm: roundVec3(entity.transform.translation),
          translationM: roundVec3(entity.transform.translation, 0.01),
          yawDeg: quaternionToYawDeg(entity.transform.rotation),
          ...(recipePath ? { recipe: shortTypeName(recipePath) } : {}),
        });
      }

      if (
        this.conveyorBeltSamples.length < MAX_BELT_SAMPLES &&
        /ConveyorBelt/i.test(shortName)
      ) {
        const spline = extractSplinePoints(entity);
        if (spline) {
          this.conveyorBeltSamples.push({
            type: shortName,
            typePath: tp,
            translationCm: roundVec3(entity.transform.translation),
            translationM: roundVec3(entity.transform.translation, 0.01),
            splinePointCount: spline.count,
            splinePoints: spline.points,
          });
        }
      }
    }
  }

  buildReportSections(includeUnlockIds: boolean) {
    const tutorialMilestones: string[] = [];
    const progressionMilestones: {
      tier: number;
      milestone: number;
      id: string;
      path: string;
    }[] = [];
    const mamNodes: { tree: string; id: string; path: string }[] = [];
    const alternateSchematics: { id: string; path: string }[] = [];
    let awesomeShopUnlocksCount = 0;
    const otherSchematics: string[] = [];

    for (const schPath of this.purchasedSchematics) {
      const id = shortTypeName(schPath);
      if (schPath.includes("/Schematics/Tutorial/")) {
        tutorialMilestones.push(id);
      } else if (schPath.includes("/Schematics/Progression/")) {
        const tierMatch = /Schematic_(\d+)-(\d+)/.exec(id);
        if (tierMatch) {
          progressionMilestones.push({
            tier: Number(tierMatch[1]),
            milestone: Number(tierMatch[2]),
            id,
            path: schPath,
          });
        } else {
          otherSchematics.push(id);
        }
      } else if (schPath.includes("/Schematics/Research/")) {
        const treeMatch = /\/Schematics\/Research\/([^/]+)\//.exec(schPath);
        mamNodes.push({
          tree: treeMatch ? treeMatch[1].replace(/_RS$/, "") : "Unknown",
          id,
          path: schPath,
        });
      } else if (schPath.includes("/Schematics/Alternate/")) {
        alternateSchematics.push({ id, path: schPath });
      } else if (schPath.includes("/Schematics/ResourceSink/")) {
        awesomeShopUnlocksCount += 1;
      } else {
        otherSchematics.push(id);
      }
    }

    progressionMilestones.sort(
      (a, b) => a.tier - b.tier || a.milestone - b.milestone,
    );
    const currentGamePhase = parseGamePhaseNumber(this.currentGamePhasePath);
    const targetGamePhase = parseGamePhaseNumber(this.targetGamePhasePath);
    const highestPurchasedTier =
      progressionMilestones.length > 0
        ? Math.max(...progressionMilestones.map((m) => m.tier))
        : 0;
    const hasCompletedOnboarding =
      tutorialMilestones.includes("Schematic_Tutorial5_C") ||
      progressionMilestones.length > 0;
    const highestAvailableTierByPhase = deriveAvailableTierFromGamePhase(
      currentGamePhase,
      hasCompletedOnboarding,
    );
    const highestAvailableTier = Math.max(
      highestPurchasedTier,
      highestAvailableTierByPhase,
    );

    const alternateRecipesFromRecipeManager = this.availableRecipes
      .filter((r) => /Alternate/i.test(r))
      .map((r) => ({ id: shortTypeName(r), path: r }));

    const allTypes = new Set<string>([
      ...this.entityCounts.keys(),
      ...this.lightweightCounts.keys(),
    ]);
    const byType: BuildingTypeCount[] = [...allTypes]
      .map((type) => {
        const entityCount = this.entityCounts.get(type) ?? 0;
        const lightweightCount = this.lightweightCounts.get(type) ?? 0;
        return {
          type,
          count: entityCount + lightweightCount,
          entityCount,
          lightweightCount,
        };
      })
      .sort((a, b) => b.count - a.count);

    const hasBounds = Number.isFinite(this.bounds.minX);
    const boundsCm = hasBounds
      ? {
          minX: round2(this.bounds.minX),
          maxX: round2(this.bounds.maxX),
          minY: round2(this.bounds.minY),
          maxY: round2(this.bounds.maxY),
          minZ: round2(this.bounds.minZ),
          maxZ: round2(this.bounds.maxZ),
          maxZBuildingType: this.maxZBuildingType,
        }
      : null;

    const boundsMeters = hasBounds
      ? {
          minX: round2(this.bounds.minX / 100),
          maxX: round2(this.bounds.maxX / 100),
          minY: round2(this.bounds.minY / 100),
          maxY: round2(this.bounds.maxY / 100),
          minZ: round2(this.bounds.minZ / 100),
          maxZ: round2(this.bounds.maxZ / 100),
          spanX: round2((this.bounds.maxX - this.bounds.minX) / 100),
          spanY: round2((this.bounds.maxY - this.bounds.minY) / 100),
          spanZ: round2((this.bounds.maxZ - this.bounds.minZ) / 100),
        }
      : null;

    return {
      players: {
        cachedPlayerCount: this.cachedPlayerCount,
        playerStateCount: this.playerStateCount,
        entries: Array.from({ length: this.cachedPlayerCount }, (_, index) => ({
          label: `Spieler ${index < 26 ? String.fromCharCode(65 + index) : index + 1}`,
        })),
      },
      progression: {
        spaceElevator: {
          currentPhase: currentGamePhase,
          currentPhasePath: this.currentGamePhasePath,
          targetPhase: targetGamePhase,
          targetPhasePath: this.targetGamePhasePath,
          isSpaceElevatorBuilt: this.isSpaceElevatorBuilt,
        },
        highestPurchasedTier,
        highestAvailableTier,
        milestones: {
          tutorialCount: tutorialMilestones.length,
          tutorial: tutorialMilestones,
          progressionCount: progressionMilestones.length,
          progression: progressionMilestones,
        },
        mamResearch: {
          unlockedTreesCount: this.unlockedResearchTrees.length,
          unlockedTrees: this.unlockedResearchTrees.map((t) => ({
            id: shortTypeName(t),
            path: t,
          })),
          unlockedNodesCount: mamNodes.length,
          unlockedNodes: mamNodes,
          unclaimedHardDrivesCount: this.unclaimedHardDrivesCount,
        },
        alternateRecipes: {
          fromHardDriveSchematicsCount: alternateSchematics.length,
          fromHardDriveSchematics: alternateSchematics,
          fromRecipeManagerCount: alternateRecipesFromRecipeManager.length,
          fromRecipeManager: alternateRecipesFromRecipeManager,
        },
        awesomeShopUnlocksCount,
        availableRecipesCount: this.availableRecipes.length,
        purchasedSchematicsTotal: this.purchasedSchematics.length,
        ...(includeUnlockIds && {
          allAvailableRecipes: this.availableRecipes.map(shortTypeName),
          allPurchasedSchematics: this.purchasedSchematics.map(shortTypeName),
        }),
        otherSchematics,
        unlockFlags: this.unlockFlags,
      },
      buildings: {
        summary: {
          totalLevels: this.totalLevels,
          totalObjectsInSave: this.totalObjects,
          totalRegularBuildables: this.totalRegularBuildables,
          totalLightweightBuildables: this.totalLightweightBuildables,
          skippedLightweightTombstones: this.skippedLightweightTombstones,
          totalBuildables:
            this.totalRegularBuildables + this.totalLightweightBuildables,
          distinctRegularTypes: this.entityCounts.size,
          distinctLightweightTypes: this.lightweightCounts.size,
          distinctTotalTypes: byType.length,
        },
        byType,
      },
      positions: {
        coordinateSystem: {
          units: "Zentimeter (Unreal Units; 100 cm = 1 m)",
          axes: "X = West(-) nach Ost(+), Y = Nord(-) nach Süd(+), Z = Höhe (positiv nach oben)",
          mapReferenceBoundsCm: {
            source: "https://satisfactory.wiki.gg/wiki/World",
            note: "Kartenreferenzwerte der Spielwelt laut Wiki (ca. 7,5 × 7,5 km); einzelne Bauwerke können darüber hinausreichen – für Kartenansichten die gemessenen Gebäudegrenzen (measuredBuildingBoundsCm / measuredBuildingBoundsMeters) verwenden.",
            northWest: { x: -324600, y: -375000 },
            southEast: { x: 425300, y: 375000 },
          },
          rotation:
            "3D-Quaternion (x, y, z, w); Yaw (Drehung in der XY-Ebene) direkt ableitbar",
          splines:
            "mSplineData enthält Kontrollpunkte (Location, ArriveTangent, LeaveTangent) relativ zur Entity-Position (transform.translation) für kubische Hermite-Kurven",
        },
        measuredBuildingBoundsCm: boundsCm,
        measuredBuildingBoundsMeters: boundsMeters,
        samples: {
          buildings: this.buildingSamples,
          lightweightBuildings: this.lightweightSamples,
          conveyorBelts: this.conveyorBeltSamples,
        },
      },
    };
  }
}

function parseStreaming(
  arrayBuffer: ArrayBuffer,
  acc: SaveProbeAccumulator,
  trackPeak: () => void,
): {
  header: SatisfactorySaveHeader;
  decompressedBytes: number;
  inflateMs: number;
  parseObjectsMs: number;
} {
  const tInflateStart = performance.now();
  const reader = new SaveReader(arrayBuffer);
  const header = SatisfactorySaveHeader.Parse(reader);
  const roughVersion = SaveReader.GetApproximateSaveVersion(header.saveVersion);
  if (roughVersion === "<U6") {
    throw new Error(
      `Spielstand-Version (${header.saveVersion}) ist älter als Update 6 und wird nicht unterstützt.`,
    );
  }
  reader.inflateChunks();
  const decompressedBytes = reader.getBufferLength();
  const inflateMs = performance.now() - tInflateStart;
  trackPeak();

  const tParseStart = performance.now();
  if (reader.context.saveVersion.header >= SaveCustomVersion.UnrealEngine5) {
    reader.readInt32();
  }
  if (
    reader.context.saveVersion.header >=
    SaveCustomVersion.SerializeDataPackageVersionAndCustomVersions
  ) {
    const objectVersionData = FSaveObjectVersionData.read(reader);
    reader.context.packageFileVersionUE5 = HierarchyVersion.CreateOnHeader(
      objectVersionData.packageFileVersion.ue5Version,
    );
  }
  if (
    reader.context.saveVersion.header >=
    SaveCustomVersion.IntroducedWorldPartition
  ) {
    SaveBodyValidation.Parse(reader);
  }

  const levelCount = reader.readInt32();
  acc.totalLevels = levelCount + 1;

  for (let j = 0; j <= levelCount; j++) {
    const levelName = j === levelCount ? header.mapName : reader.readString();
    const isPersistentLevel = levelName === header.mapName;

    const tocBlobMarker = TOCBlob.SkipOver(reader);
    const dataBlobMarker = DataBlob.SkipOver(reader);

    let levelSaveCustomVersion: number | undefined;
    let levelUe5Version: number | undefined;

    if (!isPersistentLevel) {
      if (
        reader.context.saveVersion.header >=
        SaveCustomVersion.SerializePerStreamableLevelTOCVersion
      ) {
        levelSaveCustomVersion = reader.readInt32();
      }
    }

    let destroyed: ObjectReference[][] = [];
    if (isPersistentLevel) {
      destroyed = Object.values(LevelToDestroyedActorsMap.read(reader));
    } else {
      destroyed = [ObjectReferencesList.ReadList(reader)];
      if (
        reader.context.saveVersion.header >=
        SaveCustomVersion.SerializeDataPackageVersionAndCustomVersions
      ) {
        const shouldSerializePerObjectVersionData = reader.readInt32() >= 1;
        if (shouldSerializePerObjectVersionData) {
          const levelObjectVersionData = FSaveObjectVersionData.read(reader);
          levelUe5Version =
            levelObjectVersionData.packageFileVersion.ue5Version;
        }
      }
    }

    HierarchyVersion.SetOnLevel(
      reader.context.saveVersion,
      levelSaveCustomVersion,
    );
    HierarchyVersion.SetOnLevel(
      reader.context.packageFileVersionUE5,
      levelUe5Version,
    );

    const endOfLevelPosition = reader.getBufferPosition();
    reader.jumpTo(tocBlobMarker.position);
    const countObjectHeaders = reader.readInt32();

    let totalReadInLevel = 0;
    let afterHeadersOfBatch = reader.getBufferPosition();
    let afterObjectsOfBatch = -1;

    while (totalReadInLevel < countObjectHeaders) {
      reader.jumpTo(afterHeadersOfBatch);
      const countToRead = Math.min(
        countObjectHeaders - totalReadInLevel,
        BATCH_SIZE,
      );
      const batchObjects = TOCBlob.ReadNObjectHeaders(reader, countToRead);
      afterHeadersOfBatch = reader.getBufferPosition();

      if (totalReadInLevel === 0) {
        reader.jumpTo(dataBlobMarker.position);
        reader.readInt32();
        afterObjectsOfBatch = reader.getBufferPosition();
      } else {
        reader.jumpTo(afterObjectsOfBatch);
      }

      DataBlob.ReadNObjectContents(reader, countToRead, batchObjects, 0);
      afterObjectsOfBatch = reader.getBufferPosition();
      totalReadInLevel += countToRead;

      for (const obj of batchObjects) {
        if (obj) {
          acc.processObject(obj);
        }
      }
      trackPeak();
    }

    if (
      acc.statistics &&
      afterHeadersOfBatch < tocBlobMarker.position + tocBlobMarker.length
    ) {
      reader.jumpTo(afterHeadersOfBatch);
      destroyed = isPersistentLevel
        ? Object.values(LevelToDestroyedActorsMap.read(reader))
        : [ObjectReferencesList.ReadList(reader)];
    }
    for (const refs of destroyed) {
      acc.statistics?.processDestroyed(refs);
    }

    reader.jumpTo(endOfLevelPosition);
  }

  if (reader.getBufferPosition() < reader.getBufferLength()) {
    const unresolvedCount = reader.readInt32();
    for (let i = 0; i < unresolvedCount; i++) {
      ObjectReference.read(reader);
    }
  }

  const parseObjectsMs = performance.now() - tParseStart;
  return { header, decompressedBytes, inflateMs, parseObjectsMs };
}

function parseFull(
  saveName: string,
  arrayBuffer: ArrayBuffer,
  acc: SaveProbeAccumulator,
  trackPeak: () => void,
): {
  header: SatisfactorySaveHeader;
  decompressedBytes: number;
  inflateMs: number;
  parseObjectsMs: number;
} {
  let decompressedBytes = 0;
  let inflateMs = 0;
  const tStart = performance.now();
  const save = Parser.ParseSave(saveName, arrayBuffer, {
    onDecompressedSaveBody: (buf) => {
      decompressedBytes = buf.byteLength;
      inflateMs = performance.now() - tStart;
      trackPeak();
    },
  });
  trackPeak();
  const levelEntries = Object.values(save.levels);
  acc.totalLevels = levelEntries.length;
  for (const level of levelEntries) {
    acc.statistics?.processDestroyed(level.collectables);
    for (const refs of Object.values(level.destroyedActorsMap ?? {})) {
      acc.statistics?.processDestroyed(refs);
    }
    for (const obj of level.objects) {
      acc.processObject(obj);
    }
  }
  trackPeak();
  const totalMs = performance.now() - tStart;
  return {
    header: save.header,
    decompressedBytes,
    inflateMs,
    parseObjectsMs: Math.max(0, totalMs - inflateMs),
  };
}

function parseArgs(argv: string[]): {
  savePath: string;
  outPath: string | null;
  mode: ParseMode;
  includeUnlockIds: boolean;
  includeStatistics: boolean;
} {
  let savePath: string | null = null;
  let outPath: string | null = null;
  let mode: ParseMode = "stream";
  let includeUnlockIds = false;
  let includeStatistics = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" || arg === "-o") {
      outPath = argv[++i] ?? null;
    } else if (arg === "--mode" || arg === "-m") {
      const value = argv[++i];
      if (value !== "stream" && value !== "full") {
        throw new Error(`Ungültiger Modus '${value}'. Erlaubt: stream | full.`);
      }
      mode = value;
    } else if (arg === "--include-unlock-ids") {
      includeUnlockIds = true;
    } else if (arg === "--statistics") {
      includeStatistics = true;
    } else if (arg === "--help" || arg === "-h") {
      console.error(
        "Verwendung: node src/probe.ts <pfad-zur-sav-datei> [--out <bericht.json>] [--mode stream|full] [--include-unlock-ids] [--statistics]",
      );
      process.exit(0);
    } else if (!savePath) {
      savePath = arg;
    } else if (!outPath) {
      outPath = arg;
    }
  }

  if (!savePath) {
    throw new Error(
      "Bitte den Pfad zur .sav-Datei als Argument angeben. Hilfe mit --help.",
    );
  }

  return { savePath, outPath, mode, includeUnlockIds, includeStatistics };
}

function main(): void {
  const { savePath, outPath, mode, includeUnlockIds, includeStatistics } =
    parseArgs(process.argv.slice(2));
  const resolvedSavePath = path.resolve(savePath);
  const resolvedOutPath = outPath ? path.resolve(outPath) : null;

  if (!fs.existsSync(resolvedSavePath)) {
    throw new Error(`Spielstand nicht gefunden: ${resolvedSavePath}`);
  }
  if (resolvedOutPath) {
    assertOutputDoesNotOverwriteInput(resolvedSavePath, resolvedOutPath);
  }

  const memStart = getMemoryMb();
  let sampledMaxRss = memStart.rss;
  let sampledMaxHeapUsed = memStart.heapUsed;

  const trackSampledMaxMemory = () => {
    const m = getMemoryMb();
    if (m.rss > sampledMaxRss) sampledMaxRss = m.rss;
    if (m.heapUsed > sampledMaxHeapUsed) sampledMaxHeapUsed = m.heapUsed;
  };

  const tTotalStart = performance.now();
  const tReadStart = performance.now();
  const fileBuffer = fs.readFileSync(resolvedSavePath);
  const arrayBuffer = fileBuffer.buffer.slice(
    fileBuffer.byteOffset,
    fileBuffer.byteOffset + fileBuffer.byteLength,
  );
  const readFileMs = performance.now() - tReadStart;
  const memAfterRead = getMemoryMb();
  trackSampledMaxMemory();

  const acc = new SaveProbeAccumulator();
  if (includeStatistics) acc.statistics = new SaveStatistics();
  const saveFileName = path.basename(resolvedSavePath);

  const warn = console.warn;
  let parserWarnings = 0;
  if (includeStatistics) {
    console.warn = () => {
      parserWarnings += 1;
    };
  }
  let parsed: ReturnType<typeof parseStreaming>;
  try {
    parsed =
      mode === "stream"
        ? parseStreaming(arrayBuffer, acc, trackSampledMaxMemory)
        : parseFull(saveFileName, arrayBuffer, acc, trackSampledMaxMemory);
  } catch (error) {
    if (includeStatistics) {
      throw new Error(
        "Statistik konnte nicht gelesen werden. Parserdetails wurden ausgeblendet.",
      );
    }
    throw error;
  } finally {
    console.warn = warn;
  }

  const tReportStart = performance.now();
  const sections = acc.buildReportSections(includeUnlockIds);
  const statistics = acc.statistics?.report();
  const reportMs = performance.now() - tReportStart;
  const totalMs = performance.now() - tTotalStart;
  const memEnd = getMemoryMb();
  trackSampledMaxMemory();

  const report = {
    generatedAt: new Date().toISOString(),
    parser: {
      package: "@etothepii/satisfactory-file-parser",
      license: "MIT",
      mode,
      batchSize: mode === "stream" ? BATCH_SIZE : null,
      warnings: includeStatistics ? parserWarnings : undefined,
    },
    file: {
      name: includeStatistics ? undefined : saveFileName,
      sizeBytes: fileBuffer.byteLength,
      sizeMb: toMb(fileBuffer.byteLength),
      decompressedBodyBytes: parsed.decompressedBytes,
      decompressedBodyMb: toMb(parsed.decompressedBytes),
    },
    header: {
      sessionName: includeStatistics ? undefined : parsed.header.sessionName,
      saveName: includeStatistics
        ? undefined
        : (parsed.header.saveName ?? null),
      mapName: parsed.header.mapName,
      saveHeaderType: parsed.header.saveHeaderType,
      saveVersion: parsed.header.saveVersion,
      buildVersion: parsed.header.buildVersion,
      approximateGameVersion: SaveReader.GetApproximateSaveVersion(
        parsed.header.saveVersion,
      ),
      playDurationSeconds: parsed.header.playDurationSeconds,
      playDurationFormatted: formatDuration(parsed.header.playDurationSeconds),
      saveDateTimeIso: parseSaveDateTimeIso(parsed.header.saveDateTime),
      isModdedSave: Boolean(parsed.header.isModdedSave),
      creativeModeEnabled: Boolean(parsed.header.creativeModeEnabled),
    },
    ...sections,
    statistics,
    performance: {
      durationMs: {
        total: Math.round(totalMs),
        readFile: Math.round(readFileMs),
        inflate: Math.round(parsed.inflateMs),
        parseObjects: Math.round(parsed.parseObjectsMs),
        buildReport: Math.round(reportMs),
      },
      memoryMb: {
        measurementMethod:
          "Stichprobenmaxima über process.memoryUsage() an festen Messpunkten (Start, nach Lesen, nach Inflate, pro Parse-Batch bzw. nach ParseSave, Ende); kurzzeitige Spitzen innerhalb einzelner Schritte können höher liegen.",
        start: memStart,
        afterRead: memAfterRead,
        end: memEnd,
        sampledMaxRss,
        sampledMaxHeapUsed,
      },
    },
  };

  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (resolvedOutPath) {
    assertOutputDoesNotOverwriteInput(resolvedSavePath, resolvedOutPath);
    fs.mkdirSync(path.dirname(resolvedOutPath), { recursive: true });
    fs.writeFileSync(resolvedOutPath, json, "utf8");
    console.error(
      `Bericht geschrieben nach ${resolvedOutPath} (${report.performance.durationMs.total} ms, Stichproben-Max. RSS ${report.performance.memoryMb.sampledMaxRss} MB, Stichproben-Max. Heap ${report.performance.memoryMb.sampledMaxHeapUsed} MB).`,
    );
  } else {
    process.stdout.write(json);
  }
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Fehler beim Auslesen des Spielstands: ${message}`);
  process.exit(1);
}
