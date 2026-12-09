import {
  FSaveObjectVersionData,
  HierarchyVersion,
  Level,
  ObjectReference,
  type PropertiesMap,
  SatisfactorySaveHeader,
  SaveBodyValidation,
  SaveCustomVersion,
  SaveHeaderType,
  type SaveObject,
  SaveReader,
} from "@etothepii/satisfactory-file-parser";
import type { SaveSnapshot } from "@ibso/shared/savegame";

const gameState =
  "/Game/FactoryGame/-Shared/Blueprint/BP_GameState.BP_GameState_C";
const phaseManager =
  "/Game/FactoryGame/Schematics/Progression/BP_GamePhaseManager.BP_GamePhaseManager_C";
const schematicManager =
  "/Game/FactoryGame/Schematics/Progression/BP_SchematicManager.BP_SchematicManager_C";
const recipeManager = "/Script/FactoryGame.FGRecipeManager";

const invalidFile = "Bitte wähle eine Satisfactory-Spielstanddatei (.sav).";
const damagedFile = "Die Spielstanddatei ist beschädigt oder unvollständig.";

export class SaveReadError extends Error {}

export function readSaveBool(property: {
  flags?: number;
  value: boolean;
}): boolean {
  // Parser 4.1.2 compares the UE5 CompletePropertyTag mask with 1.
  return property.flags === undefined
    ? property.value
    : (property.flags & 0x10) !== 0;
}

function classId(path: string) {
  return path.slice(path.lastIndexOf(".") + 1);
}

function referencePaths(properties: PropertiesMap, key: string): string[] {
  const property = properties[key];
  if (property?.type !== "ArrayProperty" || !Array.isArray(property.values))
    return [];

  return (property.values as unknown[]).flatMap((value) =>
    value &&
    typeof value === "object" &&
    "pathName" in value &&
    typeof value.pathName === "string"
      ? [value.pathName]
      : [],
  );
}

function idsIn(paths: string[], directory: string) {
  return [
    ...new Set(paths.filter((path) => path.includes(directory)).map(classId)),
  ].sort();
}

type ProgressObject = Pick<SaveObject, "typePath" | "properties">;
type SaveHeader = Pick<
  SatisfactorySaveHeader,
  "saveDateTime" | "sessionName" | "playDurationSeconds"
>;

export function extractSaveSnapshot(
  header: SaveHeader,
  objects: Iterable<ProgressObject>,
): SaveSnapshot {
  let phase: string | null = null;
  let purchased: string[] = [];
  let available: string[] = [];
  let elevatorBuilt = false;

  for (const { typePath, properties } of objects) {
    switch (typePath) {
      case gameState: {
        const flag = properties.mIsSpaceElevatorBuilt;
        elevatorBuilt = flag?.type === "BoolProperty" && readSaveBool(flag);
        break;
      }
      case phaseManager: {
        const current = properties.mCurrentGamePhase;
        if (current?.type === "ObjectProperty") {
          const path = current.value?.pathName;
          if (typeof path === "string") {
            phase =
              /^(GP_Project_Assembly_Phase_[1-5])(?:_C)?$/.exec(
                classId(path),
              )?.[1] ?? null;
          }
        }
        break;
      }
      case schematicManager:
        purchased = referencePaths(properties, "mPurchasedSchematics");
        break;
      case recipeManager:
        available = referencePaths(properties, "mAvailableRecipes");
        break;
    }
  }

  const hubMilestones = idsIn(purchased, "/Schematics/Tutorial/")
    .filter((id) => id.startsWith("Schematic_Tutorial"))
    .concat(
      idsIn(purchased, "/Schematics/Progression/").filter((id) =>
        /^Schematic_[1-9]-\d/.test(id),
      ),
    );
  const highestPurchasedTier = Math.max(
    0,
    ...hubMilestones.map((id) =>
      Number(/^Schematic_([1-9])-\d+/.exec(id)?.[1] ?? 0),
    ),
  );
  const phaseNumber = phase ? Number(phase.at(-1)) : 0;
  const onboardingDone =
    elevatorBuilt ||
    hubMilestones.includes("Schematic_Tutorial5_C") ||
    highestPurchasedTier > 0;
  const highestAvailableTier = Math.max(
    highestPurchasedTier,
    phaseNumber ? Math.min(9, phaseNumber * 2 + 2) : onboardingDone ? 2 : 0,
  );

  return {
    sessionName: header.sessionName,
    playDurationSeconds: header.playDurationSeconds,
    saveDateTime: new Date(Number(header.saveDateTime)).toISOString(),
    phase,
    highestPurchasedTier,
    highestAvailableTier,
    hubMilestones,
    mamNodes: idsIn(purchased, "/Schematics/Research/"),
    alternateRecipes: idsIn(available, "/Recipes/AlternateRecipes/"),
    hardDriveSchematics: idsIn(purchased, "/Schematics/Alternate/"),
  };
}

function* readProgressObjects(
  reader: SaveReader,
  mapName: string,
  report: (progress: number) => void,
  observe?: (object: SaveObject) => void,
): Generator<ProgressObject> {
  const version = reader.context.saveVersion.header;
  if (version >= SaveCustomVersion.UnrealEngine5) reader.readInt32();
  if (
    version >= SaveCustomVersion.SerializeDataPackageVersionAndCustomVersions
  ) {
    const { packageFileVersion } = FSaveObjectVersionData.read(reader);
    reader.context.packageFileVersionUE5 = HierarchyVersion.CreateOnHeader(
      packageFileVersion.ue5Version,
    );
  }
  if (version >= SaveCustomVersion.IntroducedWorldPartition) {
    SaveBodyValidation.Parse(reader);
  }

  const levelCount = reader.readInt32();
  if (levelCount < 0) throw new SaveReadError(damagedFile);

  // Report observations while each parsed level is still in memory.
  for (let index = 0; index <= levelCount; index++) {
    const name = index === levelCount ? mapName : reader.readString();
    const level = Level.Read(reader, name);
    for (const object of level.objects) {
      observe?.(object);
      if (
        object.typePath === gameState ||
        object.typePath === phaseManager ||
        object.typePath === schematicManager ||
        object.typePath === recipeManager
      ) {
        yield object;
      }
    }
    reader.onProgressCallback(reader.getBufferProgress());
  }
  if (reader.getBufferPosition() < reader.getBufferLength()) {
    const unresolvedCount = reader.readInt32();
    if (unresolvedCount < 0) throw new SaveReadError(damagedFile);
    for (let index = 0; index < unresolvedCount; index++) {
      ObjectReference.read(reader);
    }
  }
  if (reader.getBufferPosition() !== reader.getBufferLength()) {
    throw new SaveReadError(damagedFile);
  }
  report(99);
}

export function readSaveSnapshot(
  bytes: ArrayBufferLike,
  report: (progress: number) => void,
  observe?: (object: SaveObject) => void,
): SaveSnapshot {
  if (bytes.byteLength < 12) throw new SaveReadError(damagedFile);
  const bytesView = new DataView(bytes);
  const headerType = bytesView.getInt32(0, true);
  const version = bytesView.getInt32(4, true);
  if (headerType < 0 || headerType > 255 || version < 0 || version > 65535) {
    throw new SaveReadError(invalidFile);
  }
  // 4.1.2 reads 1.2 saves (version 60) although its enum predates that format.
  if (headerType > SaveHeaderType.LatestVersion || version > 60) {
    throw new SaveReadError(
      "Der Spielstand stammt aus einer zu neuen Spielversion.",
    );
  }
  if (SaveReader.GetApproximateSaveVersion(version) === "<U6") {
    throw new SaveReadError(
      "Der Spielstand stammt aus einer zu alten Spielversion.",
    );
  }

  let progress = 30;
  const reader = new SaveReader(bytes, (fraction) => {
    const percent = Math.min(98, Math.floor(30 + fraction * 68));
    if (percent > progress) {
      progress = percent;
      report(progress);
    }
  });
  reader.context.throwErrors = true;
  try {
    const header = SatisfactorySaveHeader.Parse(reader);
    report(20);
    reader.inflateChunks();
    report(progress);
    return extractSaveSnapshot(
      header,
      readProgressObjects(reader, header.mapName, report, observe),
    );
  } catch {
    throw new SaveReadError(damagedFile);
  }
}
