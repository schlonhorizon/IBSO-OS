import {
  isBuildableSubsystemSpecialProperties,
  isSaveEntity,
  type SaveObject,
} from "@etothepii/satisfactory-file-parser";
import { gameData } from "@ibso/shared/gamedata";
import type { SaveStats } from "@ibso/shared/savegame";
import { readSaveBool } from "./extract-snapshot";
import { sha256 } from "./hash";

type Fields = Record<string, unknown>;
type Counts = SaveStats["buildings"];
type Player = SaveStats["players"][number];
const assetId = /^[A-Za-z0-9_-]{1,120}$/;
const assetPath = /^\/(?:Game\/|Script\/)[\w/.-]+$/;
const vehicle =
  /^(?:BP_(?:Tractor|Truck|Explorer|GolfCart(?:Gold)?|Locomotive|FreightWagon|DroneTransport)|(?:BP|Build)_(?:Locomotive|FreightWagon|Wagon|Drone))_C$/i;
const generator = /^Build_(?:Generator|AlienPowerBuilding)/;
const machineTypes = new Set([
  ...Object.values(gameData.recipes).flatMap((recipe) => recipe.machines),
  ...Object.keys(gameData.buildings).filter((type) =>
    /^Build_(?:Miner|WaterPump|OilPump|FrackingExtractor|FrackingSmasher)/.test(
      type,
    ),
  ),
]);

function fields(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

function properties(value: unknown) {
  return fields(fields(value).properties);
}

function scalar(value: unknown) {
  return fields(value).value;
}

function values(value: unknown): unknown[] {
  const entries = fields(value).values;
  return Array.isArray(entries) ? entries : [];
}

function pairs(value: unknown): unknown[][] {
  return values(value).filter(Array.isArray);
}

function reference(value: unknown) {
  const path = fields(value).pathName;
  return typeof path === "string" ? path : "";
}

function classId(path: string) {
  return path.slice(path.lastIndexOf(".") + 1);
}

function asset(value: unknown) {
  const path = reference(value);
  const id = classId(path);
  return assetPath.test(path) && assetId.test(id) ? id : "";
}

function assets(value: unknown) {
  return [...new Set(values(value).map(asset).filter(Boolean))].sort();
}

function count(value: unknown) {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

function add(target: Counts, id: string, amount = 1) {
  if (id) target[id] = (target[id] ?? 0) + amount;
}

function handle(value: unknown) {
  const { serviceProvider, playerInfoTableIndex } = fields(value);
  return typeof serviceProvider === "number" &&
    serviceProvider >= 0 &&
    typeof playerInfoTableIndex === "number" &&
    playerInfoTableIndex >= 0
    ? {
        index: playerInfoTableIndex,
        provider: serviceProvider,
        key: `${serviceProvider}:${playerInfoTableIndex}`,
      }
    : undefined;
}

function displayName(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 256) : "";
}

function account(value: unknown) {
  const raw = fields(value).rawData;
  // The parser exposes this FUniqueNetIdRepl encoding as bytes. Decode only
  // the Steam and Epic forms observed in the 1.2 save format.
  if (!Array.isArray(raw) || raw[0] !== 241) return;
  const bytes = Uint8Array.from(raw);
  if (bytes.length < 6) return;
  const data = new DataView(bytes.buffer);
  const payload = bytes.subarray(6);
  if (data.getUint32(2, true) !== payload.length || !payload.some(Boolean))
    return;

  if (bytes[1] === 6 && payload.length === 8) {
    return `steam:${data.getBigUint64(6, true)}`;
  }
  if (bytes[1] === 1 && payload.length === 33) {
    // Preserve the complete binary Epic identity from the save. Only its hash leaves the worker.
    const id = Array.from(payload, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `epic:${id}`;
  }
}

function counts(): Counts {
  return Object.create(null);
}

function addRecipe(
  recipes: SaveStats["machineRecipes"],
  machine: string,
  recipe: string,
) {
  const perMachine = recipes[machine] ?? counts();
  add(perMachine, recipe);
  recipes[machine] = perMachine;
}

function newPlayer(): Player {
  return {
    name: "",
    accountKey: null,
    buildings: counts(),
    buildingTotal: 0,
    visitedAreas: [],
    adaMessages: [],
    favoriteSchematics: [],
    crafted: counts(),
    pickedUp: counts(),
    built: counts(),
    dismantled: counts(),
    ownedVehicles: counts(),
    machineRecipes: Object.create(null),
  };
}

export class SaveStatsCollector {
  private game: Fields = {};
  private playerStates = new Map<
    string,
    { identity: ReturnType<typeof handle>; pawn: string; stats: Player }
  >();
  private pawnNames = new Map<string, string>();
  private builders = new Map<string, Counts>();
  private builderRecipes = new Map<string, SaveStats["machineRecipes"]>();
  private historicalPlayers = new Map<string, Player>();
  private stats: SaveStats = {
    sinkPoints: [],
    sinkLevels: [],
    machines: counts(),
    machineRecipes: Object.create(null),
    powerCircuits: 0,
    powerConsumers: 0,
    dynamicPowerProducers: 0,
    generators: counts(),
    vehicles: counts(),
    buildings: counts(),
    unassignedBuildings: counts(),
    built: counts(),
    dismantled: counts(),
    crafted: counts(),
    pickedUp: counts(),
    kills: counts(),
    nutsConsumed: 0,
    lootedDropPods: 0,
    dropPodsWithLootFlag: 0,
    pendingHardDrives: 0,
    destroyedPickups: 0,
    resourceDeposits: 0,
    emptiedDeposits: 0,
    visitedAreas: [],
    discoveredItems: [],
    researchTrees: [],
    players: [],
    leaderboard: [],
  };

  private historical(path: string) {
    let player = this.historicalPlayers.get(path);
    if (!player) {
      player = newPlayer();
      this.historicalPlayers.set(path, player);
    }
    return player;
  }

  private building(type: string, builtBy: unknown) {
    add(this.stats.buildings, type);
    const key = handle(builtBy)?.key;
    if (!key) {
      add(this.stats.unassignedBuildings, type);
      return;
    }
    const byType = this.builders.get(key) ?? counts();
    add(byType, type);
    this.builders.set(key, byType);
  }

  private itemAmounts(value: unknown, category: "crafted" | "pickedUp") {
    for (const [owner, items] of pairs(value)) {
      const path = reference(owner);
      for (const [item, amount] of pairs(properties(items).ItemAmounts)) {
        const id = asset(item);
        add(this.stats[category], id, count(amount));
        if (path) add(this.historical(path)[category], id, count(amount));
      }
    }
  }

  private counters(props: Fields) {
    this.itemAmounts(props.mItemsManuallyCraftedCount, "crafted");
    this.itemAmounts(props.mItemsPickedUp, "pickedUp");
    for (const [key, amount] of pairs(props.mConsumablesConsumedCount)) {
      if (asset(key) === "Desc_Nut_C") this.stats.nutsConsumed += count(amount);
    }
    for (const [key, amount] of pairs(props.mCreaturesKilledCount)) {
      add(this.stats.kills, asset(key), count(amount));
    }
    for (const [key, entry] of pairs(props.mActorsBuiltCount)) {
      const id = asset(key);
      const data = properties(entry);
      add(this.stats.built, id, count(scalar(data.Total)));
      add(this.stats.dismantled, id, count(scalar(data.TotalDismantled)));
      for (const [category, rows] of [
        ["built", data.BuiltPerPlayer],
        ["dismantled", data.DismantledPerPlayer],
      ] as const) {
        for (const [owner, amount] of pairs(rows)) {
          const path = reference(owner);
          if (path) add(this.historical(path)[category], id, count(amount));
        }
      }
    }
  }

  observe(object: SaveObject) {
    const type = classId(object.typePath);
    if (!assetId.test(type)) return;
    const props = object.properties;
    switch (type) {
      case "BP_GameState_C":
        this.game = {
          mPlayerInfoCache: props.mPlayerInfoCache,
          mTetrominoLeaderBoard: props.mTetrominoLeaderBoard,
        };
        this.stats.visitedAreas = assets(props.mVisitedMapAreas);
        this.stats.discoveredItems = assets(props.mPickedUpItems);
        break;
      case "BP_PlayerState_C": {
        const player = this.historical(object.instanceName);
        player.visitedAreas = assets(props.mVisitedAreas);
        player.adaMessages = assets(props.mPlayedMessages);
        player.favoriteSchematics = assets(props.mFavoriteShopSchematics);
        this.playerStates.set(object.instanceName, {
          stats: player,
          pawn: reference(scalar(props.mOwnedPawn)),
          identity: handle(scalar(props.mPlatformPlayerInfoHandle)),
        });
        break;
      }
      case "Char_Player_C":
        this.pawnNames.set(
          object.instanceName,
          displayName(scalar(props.mCachedPlayerName)),
        );
        break;
      case "FGStatisticsSubsystem":
        this.counters(props);
        break;
      case "FGResourceSinkSubsystem":
        this.stats.sinkPoints = values(props.mTotalPoints).map((value) =>
          typeof value === "string" && /^\d{1,20}$/.test(value)
            ? value
            : String(count(value)),
        );
        this.stats.sinkLevels = values(props.mCurrentPointLevels).map(count);
        break;
      case "FGPowerCircuit":
        this.stats.powerCircuits++;
        break;
      case "FGPowerInfoComponent":
        if (props.mTargetConsumption !== undefined) this.stats.powerConsumers++;
        if (props.mDynamicProductionCapacity !== undefined)
          this.stats.dynamicPowerProducers++;
        break;
      case "FGScannableSubsystem":
        this.stats.lootedDropPods = values(props.mLootedDropPods).length;
        this.stats.destroyedPickups = values(props.mDestroyedPickups).length;
        break;
      case "BP_ResearchManager_C":
        this.stats.researchTrees = assets(props.mUnlockedResearchTrees);
        this.stats.pendingHardDrives = values(
          props.mUnclaimedHardDriveData,
        ).length;
        break;
      case "BP_DropPod_C":
        if (
          props.mHasBeenLooted?.type === "BoolProperty" &&
          readSaveBool(props.mHasBeenLooted)
        )
          this.stats.dropPodsWithLootFlag++;
        break;
      case "BP_ResourceDeposit_C":
        this.stats.resourceDeposits++;
        if (
          props.mIsEmptied?.type === "BoolProperty" &&
          readSaveBool(props.mIsEmptied)
        )
          this.stats.emptiedDeposits++;
        break;
      case "FGLightweightBuildableSubsystem":
        if (
          object.specialProperties &&
          isBuildableSubsystemSpecialProperties(object.specialProperties)
        ) {
          for (const group of object.specialProperties.buildables) {
            const id = asset(group.typeReference);
            if (!id) continue;
            for (const instance of group.instances) {
              const { translation, scale3d } = instance.transform;
              // Tombstones are serialized as zero scale or at the game sentinel.
              if (
                (scale3d.x === 0 && scale3d.y === 0 && scale3d.z === 0) ||
                (translation.x === 0 &&
                  translation.y === 0 &&
                  translation.z === -100000)
              )
                continue;
              this.building(id, instance.builtBy);
            }
          }
        }
        break;
    }

    if (!isSaveEntity(object)) return;
    if (
      /\/Buildable\/|\/Build_/.test(object.typePath) &&
      type !== "BP_ProjectAssembly_C"
    ) {
      this.building(type, scalar(props.BuiltBy));
    }
    const recipe = asset(scalar(props.mCurrentRecipe));
    if (recipe || machineTypes.has(type)) add(this.stats.machines, type);
    if (recipe) {
      addRecipe(this.stats.machineRecipes, type, recipe);
      const builder = handle(scalar(props.BuiltBy))?.key;
      if (builder) {
        const recipes = this.builderRecipes.get(builder) ?? Object.create(null);
        addRecipe(recipes, type, recipe);
        this.builderRecipes.set(builder, recipes);
      }
    }
    if (generator.test(type)) add(this.stats.generators, type);
    if (vehicle.test(type)) {
      add(this.stats.vehicles, type);
      const owner = reference(scalar(props.mOwningPlayerState));
      if (owner) add(this.historical(owner).ownedVehicles, type);
    }
  }

  async result() {
    const cache = values(this.game.mPlayerInfoCache);
    const knownBuilders = new Set<string>();
    const namedPlayers = new Map<string, string>();
    const seenCache = new Set<number>();
    const assignBuildings = (key: string, player: Player) => {
      if (knownBuilders.has(key)) return;
      knownBuilders.add(key);
      namedPlayers.set(key, player.name);
      player.buildings = this.builders.get(key) ?? counts();
      player.buildingTotal = Object.values(player.buildings).reduce(
        (sum, amount) => sum + amount,
        0,
      );
      player.machineRecipes =
        this.builderRecipes.get(key) ?? Object.create(null);
    };
    for (const [index, player] of [...this.playerStates.values()].entries()) {
      const { identity, stats, pawn } = player;
      const cached = identity ? properties(cache[identity.index]) : {};
      if (identity) seenCache.add(identity.index);
      await this.applyIdentity(stats, cached, this.pawnNames.get(pawn), index);
      if (identity && identity.index < cache.length)
        assignBuildings(identity.key, stats);
      this.stats.players.push(stats);
    }
    for (const [index, entry] of cache.entries()) {
      if (seenCache.has(index)) continue;
      const player = newPlayer();
      const platform = await this.applyIdentity(
        player,
        properties(entry),
        undefined,
        index,
      );
      if (!platform) continue;
      this.stats.players.push(player);
      assignBuildings(`${platform}:${index}`, player);
    }
    for (const [key, byType] of this.builders) {
      if (knownBuilders.has(key)) continue;
      for (const [type, amount] of Object.entries(byType))
        add(this.stats.unassignedBuildings, type, amount);
    }
    this.stats.leaderboard = values(this.game.mTetrominoLeaderBoard)
      .flatMap((row) => {
        const props = properties(row);
        const key = handle(scalar(props.PlayerInfoHandle))?.key;
        const name =
          displayName(scalar(props.PlayerName)) ||
          (key && namedPlayers.get(key));
        return name ? [{ name, points: count(scalar(props.Points)) }] : [];
      })
      .sort((a, b) => b.points - a.points);
    return this.stats;
  }

  private async applyIdentity(
    player: Player,
    cached: Fields,
    pawnName: string | undefined,
    index: number,
  ) {
    const platforms = values(cached.PerPlatformInfo).map(properties);
    const lastSeen = displayName(
      scalar(cached.LastSeenPlatformName),
    ).toLowerCase();
    const provider =
      lastSeen === "steam" ? 6 : lastSeen === "epic" ? 1 : undefined;
    const selected =
      platforms.find((entry) => {
        const raw = fields(scalar(entry.UniqueNetId)).rawData;
        return (
          provider !== undefined && Array.isArray(raw) && raw[1] === provider
        );
      }) ?? platforms[0];
    const accountId = account(scalar(selected?.UniqueNetId));
    player.name =
      pawnName ||
      displayName(scalar(selected?.PlayerName)) ||
      `Unbekannter Spieler ${index + 1}`;
    player.accountKey = accountId
      ? await sha256(new TextEncoder().encode(accountId))
      : null;
    return provider;
  }
}
