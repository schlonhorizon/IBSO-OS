import { SaveEntity } from "@etothepii/satisfactory-file-parser";
import { saveStatsSchema } from "@ibso/shared/savegame";
import { describe, expect, it } from "vitest";
import { SaveStatsCollector } from "./extract-stats";
import { sha256 } from "./hash";

const handle = { serviceProvider: 6, playerInfoTableIndex: 0 };
const absent = { serviceProvider: 6, playerInfoTableIndex: 2 };
const property = (value: unknown) => ({ value });
const list = (...values: unknown[]) => ({ values });
const struct = (properties: Record<string, unknown>) => ({ properties });
const ref = (id: string) => ({ pathName: `/Game/Test.${id}` });

function actor(
  type: string,
  instance: string,
  properties: Record<string, unknown>,
) {
  const entity = new SaveEntity(type, "", instance);
  entity.properties = properties as SaveEntity["properties"];
  return entity;
}

describe("Spielstand-Statistik", () => {
  it("ordnet reguläre und Lightweight-Gebäude gemeinsam zu und lässt Tombstones aus", async () => {
    const statistics = new SaveStatsCollector();
    const constructorType =
      "/Game/Test/Buildable/Constructor.Build_ConstructorMk1_C";
    statistics.observe(
      actor(constructorType, "C1", {
        BuiltBy: property(handle),
        mCurrentRecipe: property(ref("Recipe_Test_C")),
      }),
    );
    statistics.observe(
      actor(constructorType, "C2", { BuiltBy: property(absent) }),
    );
    const lightweight = actor(
      "/Script/FactoryGame.FGLightweightBuildableSubsystem",
      "Lightweight",
      {},
    );
    const instance = (scale: number, builtBy?: typeof handle) => ({
      transform: {
        translation: { x: 10, y: 0, z: 0 },
        scale3d: { x: scale, y: scale, z: scale },
      },
      builtBy,
    });
    lightweight.specialProperties = {
      type: "BuildableSubsystemSpecialProperties",
      buildables: [
        {
          typeReference: ref("Build_Foundation_C"),
          instances: [instance(1, handle), instance(1), instance(0, handle)],
        },
      ],
    } as typeof lightweight.specialProperties;
    statistics.observe(lightweight);

    const pawn = "Persistent_Level:PersistentLevel.Char_Player_C_1";
    const state = "Persistent_Level:PersistentLevel.BP_PlayerState_C_1";
    statistics.observe(
      actor("/Game/Test.BP_PlayerState_C", state, {
        mPlatformPlayerInfoHandle: property(handle),
        mOwnedPawn: property({ pathName: pawn }),
        mVisitedAreas: list(ref("Area_Test_C")),
        mPlayedMessages: list(ref("ADA_Test_C")),
        mPrivateTodoList: property("privat"),
      }),
    );
    statistics.observe(
      actor("/Game/Test.Char_Player_C", pawn, {
        mCachedPlayerName: property("Spielname"),
        mInventory: property("nicht im Ergebnis"),
      }),
    );
    const raw = new Uint8Array(14);
    raw.set([241, 6, 8, 0, 0, 0]);
    new DataView(raw.buffer).setBigUint64(6, 123456n, true);
    statistics.observe(
      actor("/Game/Test.BP_GameState_C", "Game", {
        mPlayerInfoCache: list(
          struct({
            LastSeenPlatformName: property("STEAM"),
            PerPlatformInfo: list(
              struct({ UniqueNetId: property({ rawData: [...raw] }) }),
            ),
          }),
        ),
        mTetrominoLeaderBoard: list(
          struct({ PlayerInfoHandle: property(handle), Points: property(750) }),
        ),
      }),
    );
    statistics.observe(
      actor("/Script/FactoryGame.FGStatisticsSubsystem", "Stats", {
        mItemsPickedUp: list(
          [
            { pathName: state },
            struct({ ItemAmounts: list([ref("Desc_HardDrive_C"), 1]) }),
          ],
          [
            { pathName: "" },
            struct({ ItemAmounts: list([ref("Desc_HardDrive_C"), 6]) }),
          ],
        ),
        mCreaturesKilledCount: list([ref("Creature_Test_C"), 10]),
      }),
    );
    statistics.observe(
      actor("/Script/FactoryGame.FGResourceSinkSubsystem", "Sink", {
        mTotalPoints: list("9007199254740993"),
        mCurrentPointLevels: list(12),
      }),
    );

    const stats = await statistics.result();
    expect(stats.buildings).toEqual({
      Build_ConstructorMk1_C: 2,
      Build_Foundation_C: 2,
    });
    expect(stats.unassignedBuildings).toEqual({
      Build_ConstructorMk1_C: 1,
      Build_Foundation_C: 1,
    });
    expect(stats.players).toMatchObject([
      {
        name: "Spielname",
        accountKey: await sha256(new TextEncoder().encode("steam:123456")),
        buildings: { Build_ConstructorMk1_C: 1, Build_Foundation_C: 1 },
        buildingTotal: 2,
        visitedAreas: ["Area_Test_C"],
        adaMessages: ["ADA_Test_C"],
        pickedUp: { Desc_HardDrive_C: 1 },
        machineRecipes: { Build_ConstructorMk1_C: { Recipe_Test_C: 1 } },
      },
    ]);
    const sum = (counts: Record<string, number>) =>
      Object.values(counts).reduce((a, b) => a + b, 0);
    expect(
      stats.players.reduce((n, player) => n + player.buildingTotal, 0),
    ).toBe(sum(stats.buildings) - sum(stats.unassignedBuildings));
    expect(stats.pickedUp).toEqual({ Desc_HardDrive_C: 7 });
    expect(stats.machineRecipes).toEqual({
      Build_ConstructorMk1_C: { Recipe_Test_C: 1 },
    });
    expect(stats.leaderboard).toEqual([{ name: "Spielname", points: 750 }]);
    expect(stats.sinkPoints).toEqual(["9007199254740993"]);
    expect(stats.sinkLevels).toEqual([12]);
    expect(stats.kills).toEqual({ Creature_Test_C: 10 });
    const serialized = JSON.stringify(stats);
    expect(serialized).not.toMatch(
      /123456|rawData|Persistent_Level|privat|nicht im Ergebnis/,
    );
    expect(saveStatsSchema.parse(JSON.parse(serialized))).toEqual(stats);
    for (const field of [
      "rawData",
      "inventory",
      "position",
      "transform",
      "guid",
    ]) {
      expect(saveStatsSchema.safeParse({ ...stats, [field]: {} }).success).toBe(
        false,
      );
      expect(
        saveStatsSchema.safeParse({
          ...stats,
          players: [{ ...stats.players[0], [field]: {} }],
        }).success,
      ).toBe(false);
    }
  });

  it("hasht binäre Epic-Konto-IDs aus dem Spielstand", async () => {
    const statistics = new SaveStatsCollector();
    const id = Array.from({ length: 33 }, (_, index) => index);
    statistics.observe(
      actor("/Game/Test.BP_GameState_C", "Game", {
        mPlayerInfoCache: list(
          struct({
            LastSeenPlatformName: property("Epic"),
            PerPlatformInfo: list(
              struct({
                PlayerName: property("Epic-Spielname"),
                UniqueNetId: property({
                  rawData: [241, 1, 33, 0, 0, 0, ...id],
                }),
              }),
            ),
          }),
        ),
      }),
    );
    const hexadecimal = id
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    const stats = await statistics.result();
    expect(stats.players).toMatchObject([
      {
        name: "Epic-Spielname",
        accountKey: await sha256(
          new TextEncoder().encode(`epic:${hexadecimal}`),
        ),
      },
    ]);
    expect(JSON.stringify(stats)).not.toContain(hexadecimal);
  });
});
