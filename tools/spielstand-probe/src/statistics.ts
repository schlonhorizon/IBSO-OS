import {
  type BuildableSubsystemSpecialProperties,
  isSaveEntity,
  type ObjectReference,
  type SaveObject,
} from "@etothepii/satisfactory-file-parser";

type Fields = Record<string, unknown>;
type Instance =
  BuildableSubsystemSpecialProperties["buildables"][number]["instances"][number];

const playerClass = /\b(?:BP_PlayerState|Char_Player)_C$/;
const relatedClass =
  /Player|Inventory|Health|Hotbar|Shortcut|ShoppingList|Equipment|GameState/i;
const counterClass =
  /Statistic|Stats|Sink|Collect(ed|able|ible)|Production|Throughput|PowerCircuit|PowerInfo|SchematicManager|ResearchManager|RecipeManager|GamePhase|ProjectAssembly|UnlockSubsystem|CentralStorage|Dimensional|Portal|Teleporter|Train|Railroad|Locomotive|Wagon|Drone|DockingStation|Tractor|Truck|Explorer|Golfcart|Death|Crate|DropPod|Artifact|Crystal|Shrine|ResourceDeposit|Scannable|TimeSubsystem|CreatureSpawner/i;
const buildingSampleClass =
  /\.(?:Build_(?:Foundation[^.]*|ConveyorBeltMk\d+|ConstructorMk1|Generator[^.]*))_C$/;
const attributionField =
  /builtby|owner|creator|createdby|constructedby|placedby|player|timestamp|buildtime|creationtime|constructtime|placementtime/i;
const assetPath = /^\/(?:Game\/FactoryGame\/|Script\/FactoryGame\.)[\w/.-]+$/;
const schemaKey = /^[a-zA-Z_][\w]*$/;
const propertyType = /^\w+Property$/;

function increment(counts: Map<string, number>, key: string, count = 1): void {
  counts.set(key, (counts.get(key) ?? 0) + count);
}

function sortedCounts(counts: Map<string, number>) {
  return [...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([key, count]) => ({ key, count }));
}

function asFields(value: unknown): Fields | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : undefined;
}

function summarizeKeys(record: Fields) {
  return Object.keys(record)
    .filter((key) => schemaKey.test(key))
    .sort();
}

function playerHandle(value: unknown): Instance["builtBy"] {
  const record = asFields(asFields(value)?.value);
  const provider = record?.serviceProvider;
  const index = record?.playerInfoTableIndex;
  if (typeof provider === "number" && typeof index === "number") {
    return { serviceProvider: provider, playerInfoTableIndex: index };
  }
}

function tagType(tag: unknown): string | undefined {
  const name = asFields(tag)?.name;
  return typeof name === "string" && schemaKey.test(name) ? name : undefined;
}

function sampleClass(type: string): boolean {
  return buildingSampleClass.test(type) || counterClass.test(type);
}

export class SaveStatistics {
  private readonly classes = new Map<string, number>();
  private readonly lightweightClasses = new Map<string, number>();
  private readonly lightweightTombstones = new Map<string, number>();
  private readonly lightweightBuilders = new Map<string, Map<string, number>>();
  private readonly regularBuildableFields = new Map<
    string,
    Map<string, number>
  >();
  private readonly destroyedReferences = new Map<string, number>();
  private readonly buildingSamples = new Map<string, SaveObject>();
  private readonly lightweightSamples = new Map<string, Instance>();
  private readonly counterSamples = new Map<string, SaveObject>();
  private readonly counterFields = new Map<string, Map<string, number>>();
  private readonly relatedObjects = new Map<string, SaveObject>();
  private readonly referenceIds = new Map<string, number>();
  private readonly playerLabels = new Map<string, string>();
  private readonly recipeCounts = new Map<string, number>();
  private readonly selectedPlayerObjects: SaveObject[] = [];
  private lightweightVersion: number | undefined;

  processDestroyed(references: readonly ObjectReference[]): void {
    for (const { pathName } of references) {
      // Placed map actors end in a generated suffix. Group by actor family.
      const family = /(?:^|\.)([\w]+?_C)(?:_\w+)?$/.exec(pathName)?.[1];
      increment(this.destroyedReferences, family ?? "(andere Referenzform)");
    }
  }

  processLightweight(
    special: BuildableSubsystemSpecialProperties,
    isTombstone: (transform: Instance["transform"]) => boolean,
  ): void {
    this.lightweightVersion = special.currentLightweightVersion;
    for (const { typeReference, instances } of special.buildables) {
      const type = typeReference.pathName;
      const builders =
        this.lightweightBuilders.get(type) ?? new Map<string, number>();
      for (const instance of instances) {
        if (isTombstone(instance.transform)) {
          increment(this.lightweightTombstones, type);
          continue;
        }
        increment(this.lightweightClasses, type);
        const handle = instance.builtBy;
        increment(builders, handle ? this.handleKey(handle) : "(fehlt)");
        if (
          buildingSampleClass.test(type) &&
          !this.lightweightSamples.has(type)
        ) {
          this.lightweightSamples.set(type, instance);
        }
      }
      if (builders.size > 0) {
        this.lightweightBuilders.set(type, builders);
      }
    }
  }

  processObject(object: SaveObject): void {
    const type = object.typePath;
    const properties = object.properties ?? {};
    increment(this.classes, type);
    if (
      relatedClass.test(type) ||
      /(?:Char_Player_C|BP_PlayerState_C)_\d+[.:]/.test(object.instanceName)
    ) {
      this.relatedObjects.set(object.instanceName, object);
    }
    const handle = playerHandle(properties.mPlatformPlayerInfoHandle);
    if (
      /\.BP_PlayerState_C$/.test(type) &&
      handle &&
      handle.playerInfoTableIndex >= 0
    ) {
      this.playerLabels.set(
        object.instanceName,
        `Spieler ${String.fromCharCode(65 + handle.playerInfoTableIndex)}`,
      );
    }
    if (playerClass.test(type) || /\.BP_GameState_C$/.test(type)) {
      this.selectedPlayerObjects.push(object);
    }
    if (counterClass.test(type)) {
      if (!this.counterSamples.has(type)) {
        this.counterSamples.set(type, object);
      }
      const fields = this.counterFields.get(type) ?? new Map<string, number>();
      for (const key of Object.keys(properties)) {
        increment(fields, key);
      }
      this.counterFields.set(type, fields);
    }
    if (buildingSampleClass.test(type) && !this.buildingSamples.has(type)) {
      this.buildingSamples.set(type, object);
    }
    if (isSaveEntity(object) && /\/Buildable\/|\/Build_/.test(type)) {
      const recipe = asFields(
        asFields(properties.mCurrentRecipe)?.value,
      )?.pathName;
      if (typeof recipe === "string" && assetPath.test(recipe))
        increment(this.recipeCounts, recipe);
      for (const [key, property] of Object.entries(properties)) {
        if (!attributionField.test(key) && !sampleClass(type)) continue;
        const fields =
          this.regularBuildableFields.get(type) ?? new Map<string, number>();
        increment(fields, key);
        const handle = playerHandle(property);
        if (handle) {
          increment(fields, `${key} ${this.handleKey(handle)}`);
        }
        this.regularBuildableFields.set(type, fields);
      }
    }
  }

  private handleKey(handle: NonNullable<Instance["builtBy"]>): string {
    return `${handle.serviceProvider}:${handle.playerInfoTableIndex}`;
  }

  private reference(pathName: string): string {
    if (!pathName || assetPath.test(pathName)) return pathName;
    const player = this.playerLabels.get(pathName);
    if (player) return player;
    const known = this.referenceIds.get(pathName);
    if (known !== undefined) return `Objekt ${known}`;
    const id = this.referenceIds.size + 1;
    this.referenceIds.set(pathName, id);
    return `Objekt ${id}`;
  }

  // Only game asset refs, schema metadata and numeric/boolean data are exposed.
  // Account IDs, arbitrary text, instance paths and unparsed bytes stay private.
  private evidence(
    value: unknown,
    resolve?: (path: string) => void,
    limit = 3,
    declaredType?: string,
  ): unknown {
    if (Array.isArray(value)) {
      const examples = value
        .slice(0, limit)
        .map((item) => this.evidence(item, resolve, limit, declaredType));
      return { length: value.length, examples };
    }
    const record = asFields(value);
    if (!record) {
      if (typeof value === "bigint") return value.toString();
      if (typeof value === "string") {
        if (
          /^(?:U?Int64Property)$/.test(declaredType ?? "") &&
          /^-?\d+$/.test(value)
        )
          return value;
        return value ? "(Text ausgeblendet)" : "";
      }
      return value;
    }
    if (
      typeof record.pathName === "string" &&
      typeof record.levelName === "string"
    ) {
      if (record.pathName) resolve?.(record.pathName);
      return { reference: this.reference(record.pathName) };
    }
    const type = typeof record.type === "string" ? record.type : undefined;
    const tag = asFields(record.propertyTagType);
    const childTags = Array.isArray(tag?.children)
      ? tag.children.map(tagType)
      : [];
    const fields = Object.fromEntries(
      summarizeKeys(record).flatMap((key) => {
        const child = record[key];
        if (child === undefined) return [];
        if (key === "rawBytes" || key === "rawData" || key === "trailingData") {
          return [[key, Array.isArray(child) ? child.length : null]];
        }
        if (key === "mDestroyedPickups" || key === "mLootedDropPods") {
          const set = asFields(child);
          if (set?.type === "SetProperty" && Array.isArray(set.values)) {
            return [
              [key, { type: set.type, values: { length: set.values.length } }],
            ];
          }
        }
        if (
          /^(guid|propertyGuid|structGuid|eosData|steamPlayerData|accountIds|offlineId)$/i.test(
            key,
          )
        ) {
          return [[key, "(vorhanden, ausgeblendet)"]];
        }
        if (
          key === "type" &&
          typeof child === "string" &&
          schemaKey.test(child)
        ) {
          return [[key, child]];
        }
        if (
          key === "value" &&
          record.type === "BoolProperty" &&
          typeof record.flags === "number"
        ) {
          return [[key, (record.flags & 0x10) !== 0 || child === true]];
        }
        if (
          ["name", "flags", "propertyTagType", "tag"].includes(key) &&
          typeof record.type === "string" &&
          propertyType.test(record.type)
        ) {
          return [];
        }
        if (
          key === "values" &&
          type === "MapProperty" &&
          Array.isArray(child)
        ) {
          return [
            [
              key,
              {
                length: child.length,
                examples: child.slice(0, limit).map(([mapKey, mapValue]) => ({
                  key: this.evidence(mapKey, resolve, limit, childTags[0]),
                  value: this.evidence(mapValue, resolve, limit, childTags[1]),
                })),
              },
            ],
          ];
        }
        return [
          [
            key,
            this.evidence(
              child,
              resolve,
              limit,
              key === "values"
                ? childTags[0]
                : key === "value"
                  ? type
                  : undefined,
            ),
          ],
        ];
      }),
    );
    if (childTags.length > 0) fields.elementTypes = childTags;
    return fields;
  }

  private objectEvidence(
    object: SaveObject,
    resolve?: (path: string) => void,
    limit = 3,
  ) {
    const entity = isSaveEntity(object) ? object : undefined;
    const parent =
      "parentEntityName" in object ? object.parentEntityName : undefined;
    if (typeof parent === "string" && parent) resolve?.(parent);
    return {
      id: this.reference(object.instanceName),
      classPath: object.typePath,
      parent: typeof parent === "string" ? this.reference(parent) : undefined,
      transform: entity?.needTransform ? entity.transform : undefined,
      wasPlacedInLevel: entity?.wasPlacedInLevel,
      components: entity?.components?.map((component) => {
        resolve?.(component.pathName);
        return this.reference(component.pathName);
      }),
      properties: this.evidence(object.properties, resolve, limit),
      specialProperties: this.evidence(object.specialProperties),
      trailingDataBytes: object.trailingData?.length ?? 0,
    };
  }

  report() {
    const playerObjects = new Set(this.selectedPlayerObjects);
    const followPlayerReference = (path: string) => {
      const target = this.relatedObjects.get(path);
      if (target) playerObjects.add(target);
    };
    const playerEvidence = [];
    for (const object of playerObjects) {
      playerEvidence.push(
        this.objectEvidence(
          object,
          /\.BP_GameState_C$/.test(object.typePath)
            ? undefined
            : followPlayerReference,
          Infinity,
        ),
      );
    }
    return {
      objectClasses: sortedCounts(this.classes).map(({ key, count }) => ({
        classPath: key,
        count,
        statisticsCandidate: counterClass.test(key) || relatedClass.test(key),
      })),
      destroyedReferenceFamilies: sortedCounts(this.destroyedReferences),
      configuredRecipes: sortedCounts(this.recipeCounts),
      players: playerEvidence,
      lightweight: {
        version: this.lightweightVersion,
        classes: sortedCounts(this.lightweightClasses).map(
          ({ key, count }) => ({
            classPath: key,
            count,
            tombstones: this.lightweightTombstones.get(key) ?? 0,
            builtByHandles: sortedCounts(
              this.lightweightBuilders.get(key) ?? new Map(),
            ),
            example: this.evidence(this.lightweightSamples.get(key)),
          }),
        ),
        tombstones: sortedCounts(this.lightweightTombstones),
      },
      regularBuildableFields: [...this.regularBuildableFields].map(
        ([classPath, fields]) => ({
          classPath,
          fields: sortedCounts(fields),
        }),
      ),
      buildings: [...this.buildingSamples.values()].map((object) =>
        this.objectEvidence(object),
      ),
      counters: [...this.counterSamples].map(([classPath, object]) => ({
        ...this.objectEvidence(
          object,
          undefined,
          /FGStatisticsSubsystem|FGScannableSubsystem/.test(classPath)
            ? Infinity
            : 3,
        ),
        fields: sortedCounts(this.counterFields.get(classPath) ?? new Map()),
      })),
    };
  }
}
