#!/usr/bin/env python3
"""Convert the pinned Satisfactory CommunityResources dump into planner data."""

import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "packages/shared/src/gamedata/data.json"
COMMIT = "9a38fc1b383586d2c1dcf46a070e8f1bd3e60f4b"
SOURCE = f"https://raw.githubusercontent.com/0xjc/SatisfactoryLP/{COMMIT}/Docs.json"
SOURCE_SHA256 = "2351035c70bfe83374eefe048ec292364ff3e9867698e2477a01c3a297584a73"
WIKI = "https://satisfactory.wiki.gg/wiki/"

FORMS = {"RF_SOLID": "solid", "RF_LIQUID": "liquid", "RF_GAS": "gas"}
MAKERS = {"FGBuildableManufacturer", "FGBuildableManufacturerVariablePower"}
EXTRACTORS = {
    "FGBuildableResourceExtractor", "FGBuildableWaterPump",
    "FGBuildableFrackingExtractor", "FGBuildableFrackingActivator",
}
PURITIES = {"impure": 0.5, "normal": 1, "pure": 2}
HAND_CRAFTING = {"BP_WorkBenchComponent_C", "BP_WorkshopComponent_C"}
BUILD_GUN = {"FGBuildGun", "BP_BuildGun_C"}
AUTOMATED_BENCH = {"FGBuildableAutomatedWorkBench", "Build_AutomatedWorkBench_C"}
SCHEMATIC_TYPES = {
    "EST_Tutorial": "tutorial", "EST_Milestone": "milestone", "EST_MAM": "mam",
    "EST_HardDrive": "hardDriveResearch", "EST_Alternate": "hardDriveReward",
    "EST_ResourceSink": "shop", "EST_Customization": "customization", "EST_Custom": "other",
}
SYSTEM_FLAGS = {
    "map": ["Schematic_1-3_C"],
    "buildingEfficiency": ["Schematic_1-2_C"],
    "buildingOverclock": ["Research_PowerSlugs_2_C"],
    "blueprints": ["Schematic_4-5_C"],
    "customizer": ["CustomizerUnlock_ColourSwatches_C"],
}
# Native blueprints without recipe descriptors in this CommunityResources snapshot.
DEFAULT_CUSTOMIZATIONS = {
    "Recipe_Material_Foundation_Default_C": "FICSIT Foundation Material",
    "Recipe_Material_Wall_Orange_C": "FICSIT Wall Material",
    "Recipe_Material_Roof_Ficsit_C": "FICSIT Roof Material",
}
CLASS_RE = re.compile(r"""(?:/Game/[^.'"\s]+|/Script/FactoryGame)\.([\w-]+)(?=['"])""")
AMOUNT_RE = re.compile(r'\.([\w-]+)\'",Amount=(\d+)\)')


def load_source(local_file):
    if local_file:
        contents = local_file.read_bytes()
    else:
        with urlopen(SOURCE, timeout=30) as response:
            contents = response.read()
    if hashlib.sha256(contents).hexdigest() != SOURCE_SHA256:
        raise ValueError(f"SHA-256 stimmt nicht mit dem gepinnten Dump überein: {SOURCE}")
    return {
        group["NativeClass"].rsplit(".", 1)[-1].rstrip("'"): group["Classes"]
        for group in json.loads(contents.decode("utf-16"))
    }


def number(row, field):
    return float(row[field])


def refs(value):
    return CLASS_RE.findall(value)


def quantities(value, items):
    pairs = AMOUNT_RE.findall(value)
    if len(pairs) != value.count("Amount="):
        raise ValueError(f"Unlesbare Mengenangabe: {value}")
    return [
        {"id": key, "amount": int(amount) / (1000 if is_fluid(items, key) else 1)}
        for key, amount in pairs
    ]


def is_fluid(items, key):
    return key in items and items[key]["form"] != "solid"


def read_items(rows):
    translations = json.loads(Path(__file__).with_name("item-names-de.json").read_text("utf-8"))
    items = {}
    for key, row in rows.items():
        if row.get("mForm") not in FORMS:
            continue
        item = {
            "nameEn": row["mDisplayName"], "nameDe": translations[key],
            "form": FORMS[row["mForm"]],
        }
        energy = number(row, "mEnergyValue")
        if energy:
            item["energyMj"] = energy * (1000 if item["form"] != "solid" else 1)
        items[key] = item
    for key, name in (
        ("Desc_HardDrive_C", "Hard Drive"), ("Desc_ResourceSinkCoupon_C", "FICSIT Coupon"),
    ):
        items[key] = {"nameEn": name, "nameDe": translations[key], "form": "solid"}
    return items


def building_lookup(buildings, rows):
    # Building descriptors and placed actors have distinct class names. Use the
    # actor ID where it can be resolved from the descriptor or recipe stem.
    by_name = {key.lower(): key for key in buildings}
    aliases = {
        "Desc_CatwalkTurn_C": "Build_CatwalkCorner_C",
        "Desc_CentralStorage_C": "Build_CentralStorage_C",
        "Desc_PipeHyperStart_C": "Build_PipeHyperStart_C",
        "Desc_PowerPoleWallDoubleMk2_C": "Build_PowerPoleWallDouble_Mk2_C",
        "Desc_PowerPoleWallDoubleMk3_C": "Build_PowerPoleWallDouble_Mk3_C",
        "Desc_PowerPoleWallMk2_C": "Build_PowerPoleWall_Mk2_C",
        "Desc_PowerPoleWallMk3_C": "Build_PowerPoleWall_Mk3_C",
        "Desc_WalkwayTurn_C": "Build_WalkwayTurn_C",
        "Desc_xmassLights_C": "Build_XmassLightsLine_C",
    }

    def resolve(descriptor, recipe, name):
        candidate = "Build_" + descriptor.removeprefix("Desc_")
        by_recipe = "Build_" + recipe.removeprefix("Recipe_")
        actor = aliases.get(descriptor) or by_name.get(candidate.lower()) or by_name.get(by_recipe.lower())
        if actor is None:
            # Vehicles or components without an actor mapping in the dump.
            buildings.setdefault(descriptor, {"nameEn": rows[descriptor].get("mDisplayName") or name})
            return descriptor
        buildings.setdefault(actor, {"nameEn": name})
        return actor

    return resolve


def read_recipes(groups, rows, items, buildings):
    resolve_building = building_lookup(buildings, rows)
    recipes = {}
    variable_makers = {row["ClassName"] for row in groups["FGBuildableManufacturerVariablePower"]}
    for native_class in ("FGRecipe", "FGCustomizationRecipe"):
        for row in groups[native_class]:
            key = row["ClassName"]
            producers = set(refs(row["mProducedIn"]))
            outputs = quantities(row["mProduct"], items)
            if native_class == "FGCustomizationRecipe":
                kind = "customization"
                seconds = None
            elif producers & BUILD_GUN:
                kind = "construction"
                seconds = None
                outputs = [
                    {**output, "id": resolve_building(output["id"], key, row["mDisplayName"])}
                    for output in outputs
                ]
            elif producers:
                kind = "manufacturing"
                seconds = number(row, "mManufactoringDuration")
            else:
                kind = "inactive"
                seconds = None
            recipe = {
                "kind": kind, "nameEn": row["mDisplayName"], "seconds": seconds,
                "alternate": "/Recipes/AlternateRecipes/" in row["FullName"],
                "machines": sorted(producers - BUILD_GUN - HAND_CRAFTING - AUTOMATED_BENCH),
                "handStations": sorted(producers & HAND_CRAFTING),
                "inputs": quantities(row["mIngredients"], items), "outputs": outputs,
            }
            if row["mRelevantEvents"]:
                recipe["events"] = row["mRelevantEvents"].strip("()").split(",")
            if recipe["handStations"]:
                recipe["manualDurationMultiplier"] = number(row, "mManualManufacturingMultiplier")
            if producers & variable_makers:
                minimum = number(row, "mVariablePowerConsumptionConstant")
                recipe["powerMw"] = {
                    "min": minimum, "max": minimum + number(row, "mVariablePowerConsumptionFactor"),
                }
            recipes[key] = recipe
    for key, name in DEFAULT_CUSTOMIZATIONS.items():
        recipes[key] = {
            "kind": "customization", "nameEn": name, "seconds": None, "alternate": False,
            "machines": [], "handStations": [], "inputs": [], "outputs": [], "keyOnly": True,
        }
    return recipes


def clock_settings(row, default_slots, shard_step, somersloop_boost):
    can_clock = row["mCanChangePotential"] == "True"
    shard_slots = default_slots if can_clock else 0
    if can_clock and row["mOverridePotentialShardSlots"] == "True":
        shard_slots = int(row["mPotentialShardSlots"])
    loop_slots = 0
    if row["mCanChangeProductionBoost"] == "True":
        loop_slots = int(row["mProductionShardSlotSize"]) if row["mOverrideProductionShardSlotSize"] == "True" else 1
    return {
        "minClock": number(row, "mMinPotential") if can_clock else 1,
        "maxClock": number(row, "mMaxPotential") + shard_slots * shard_step,
        "powerShardSlots": shard_slots,
        "somersloopSlots": loop_slots,
        "outputBonusPerSomersloop": (
            somersloop_boost * number(row, "mProductionShardBoostMultiplier") if loop_slots else 0
        ),
    }


def read_extractor(row, kind, mineral_ids):
    key = row["ClassName"]
    fluid = kind != "miner"
    resources = refs(row["mAllowedResources"]) if row["mOnlyAllowCertainResources"] == "True" else mineral_ids
    rate = 60 * number(row, "mItemsPerCycle") / number(row, "mExtractCycleTime")
    if fluid:
        rate /= 1000
    result = {
        "kind": kind, "resources": resources, "unit": "m3" if fluid else "items",
        "ratesPerMinute": (
            {"normal": rate} if kind == "water"
            else {purity: rate * factor for purity, factor in PURITIES.items()}
        ),
    }
    if kind == "miner":
        result["tier"] = int(re.search(r"Mk(\d)", key)[1])
    if kind == "wellExtractor":
        result["clockFrom"] = "Build_FrackingSmasher_C"
    return result


def read_factory(groups, rows, items, modifiers):
    machines, extraction, logistics, generators = {}, {}, {}, {}
    mineral_ids = sorted(
        row["ClassName"] for row in groups["FGResourceDescriptor"] if row["mForm"] == "RF_SOLID"
    )
    for native_class, entries in groups.items():
        for row in entries:
            key = row["ClassName"]
            is_generator = native_class.startswith("FGBuildableGenerator") or native_class == "FGBuildablePowerBooster"
            if native_class in MAKERS | EXTRACTORS or is_generator:
                machine = {
                    "basePowerMw": number(row, "mPowerConsumption"),
                    **clock_settings(
                        row, modifiers["defaultPowerShardSlots"], modifiers["clockBonusPerPowerShard"],
                        modifiers["somersloopBaseOutputBonus"],
                    ),
                }
                if native_class == "FGBuildableManufacturerVariablePower":
                    machine["powerRangeMw"] = {
                        "min": number(row, "mEstimatedMininumPowerConsumption"),
                        "max": number(row, "mEstimatedMaximumPowerConsumption"),
                    }
                machines[key] = machine
            if native_class in EXTRACTORS and native_class != "FGBuildableFrackingActivator":
                kind = "miner" if key.startswith("Build_Miner") else {
                    "FGBuildableResourceExtractor": "oil", "FGBuildableWaterPump": "water",
                    "FGBuildableFrackingExtractor": "wellExtractor",
                }[native_class]
                extraction[key] = read_extractor(row, kind, mineral_ids)
            if native_class in {"FGBuildableConveyorBelt", "FGBuildableConveyorLift"}:
                logistics[key] = {
                    "kind": "belt" if native_class == "FGBuildableConveyorBelt" else "lift",
                    "tier": int(re.search(r"Mk(\d)", key)[1]),
                    "ratePerMinute": number(row, "mSpeed") / 2,
                }
            if native_class == "FGBuildablePipeline":
                logistics[key] = {
                    "kind": "pipe", "tier": 2 if "MK2" in key else 1,
                    "ratePerMinute": 60 * number(row, "mFlowLimit"),
                }
            if native_class in {"FGBuildableGeneratorFuel", "FGBuildableGeneratorNuclear"}:
                generators[key] = fuel_generator(row, items, number(row, "mPowerProduction"))

    geothermal = rows["Build_GeneratorGeoThermal_C"]
    peak = number(geothermal, "mVariablePowerProductionFactor")
    generators["Build_GeneratorGeoThermal_C"] = {
        "kind": "geothermal", "cycleSeconds": number(geothermal, "mVariablePowerProductionCycleLength"),
        "powerByPurityMw": {
            purity: {"min": peak * scale / 2, "max": peak * scale * 1.5}
            for purity, scale in PURITIES.items()
        },
    }
    augmenter = rows["Build_AlienPowerBuilding_C"]
    matrix = rows["Desc_AlienPowerFuel_C"]
    generators["Build_AlienPowerBuilding_C"] = {
        "kind": "gridBoost", "powerMw": number(augmenter, "mBasePowerProduction"),
        "gridBonus": number(augmenter, "mBaseBoostPercentage"),
        "boostFuel": {"id": matrix["ClassName"], "amount": 60 / number(matrix, "mBoostDuration")},
        "fueledGridBonus": number(augmenter, "mBaseBoostPercentage") + number(matrix, "mBoostPercentage"),
    }
    machines["Build_AlienPowerBuilding_C"].update(
        minClock=1, maxClock=1, powerShardSlots=0,
    )
    # Extractor output follows the pressurizer clock. The pressurizer pays the MW.
    machines["Build_FrackingExtractor_C"].update(minClock=1, maxClock=1, powerShardSlots=0)
    generators["Build_TradingPost_C"] = {
        **fuel_generator(rows["Build_GeneratorBiomass_Automated_C"], items, 20),
        "unitsUnlockedBy": ["Schematic_Tutorial1_5_C", "Schematic_Tutorial4_C"],
    }
    return machines, extraction, logistics, generators


def fuel_generator(row, items, power):
    fuels = []
    for fuel in row["mFuel"]:
        key = fuel["mFuelClass"]
        rate = 60 * power / items[key]["energyMj"]
        entry = {"id": key, "amount": rate}
        if fuel["mSupplementalResourceClass"]:
            entry["supplemental"] = {
                "id": fuel["mSupplementalResourceClass"],
                "amount": power * number(row, "mSupplementalToPowerRatio") * 60 / 1000,
            }
        if fuel["mByproduct"]:
            entry["byproduct"] = {"id": fuel["mByproduct"], "amount": rate * int(fuel["mByproductAmount"])}
        fuels.append(entry)
    return {
        "kind": "fuel", "powerMw": power, "followsDemand": row["mIsFullBlast"] == "False",
        "fuels": fuels,
    }


def read_schematics(groups, items, recipes):
    schematics, research_trees = {}, {}
    for row in groups["FGSchematic"]:
        key = row["ClassName"]
        kind = SCHEMATIC_TYPES[row["mType"]]
        unlocks = row["mUnlocks"]
        recipe_ids = sorted({id_ for unlock in unlocks for id_ in refs(unlock.get("mRecipes", ""))})
        schematic = {
            "kind": kind, "nameEn": row["mDisplayName"], "tier": int(row["mTechTier"]),
            "cost": quantities(row["mCost"], items),
            "recipes": recipe_ids,
            "buildings": sorted({
                output["id"] for recipe_id in recipe_ids for output in recipes[recipe_id]["outputs"]
                if recipes[recipe_id]["kind"] == "construction"
            }),
            "schematics": sorted({id_ for unlock in unlocks for id_ in refs(unlock.get("mSchematics", ""))}),
        }
        dependencies = []
        for dependency in row["mSchematicDependencies"]:
            if dependency["Class"] == "BP_SchematicPurchasedDependency_C":
                dependencies.append({
                    "mode": "all" if dependency["mRequireAllSchematicsToBePurchased"] == "True" else "any",
                    "schematics": refs(dependency["mSchematics"]),
                })
            elif dependency["mGamePhase"] == "EGP_Victory":
                schematic["requiredPhase"] = "GP_Project_Assembly_Phase_5"
            else:
                raise ValueError(f"Unbekannte Abhängigkeit: {dependency}")
        if dependencies:
            schematic["requires"] = dependencies
        if row["mRelevantEvents"]:
            schematic["events"] = row["mRelevantEvents"].strip("()").split(",")
        if kind in {"mam", "hardDriveResearch"}:
            tree_name = row["FullName"].split("/Research/")[1].split("/")[0].removesuffix("_RS")
            tree = f"BPD_ResearchTree_{tree_name}_C"
            schematic["researchTree"] = tree
            research_trees.setdefault(tree, {"nodes": []})["nodes"].append(key)
        schematics[key] = schematic
    schematics["Schematic_Tutorial5_C"]["unlocksTiers"] = [1, 2]
    return schematics, research_trees


def phases():
    deliveries = [
        ("Distribution Platform", [3, 4], {1: 50}),
        ("Construction Dock", [5, 6], {1: 1000, 2: 1000, 3: 100}),
        ("Main Body", [7, 8], {2: 2500, 4: 500, 5: 100}),
        ("Propulsion", [9], {6: 500, 7: 500, 8: 250, 9: 100}),
        ("Assembly", [], {9: 1000, 10: 1000, 11: 200, 12: 256}),
    ]
    return {
        f"GP_Project_Assembly_Phase_{i}": {
            "nameEn": name, "number": i, "unlocksTiers": tiers,
            "cost": [{"id": f"Desc_SpaceElevatorPart_{id_}_C", "amount": amount} for id_, amount in cost.items()],
        }
        for i, (name, tiers, cost) in enumerate(deliveries, 1)
    }


def build_data(groups):
    rows = {row["ClassName"]: row for entries in groups.values() for row in entries}
    items = read_items(rows)
    buildings = {
        row["ClassName"]: {"nameEn": row["mDisplayName"]}
        for native_class, entries in groups.items() if native_class.startswith("FGBuildable")
        for row in entries
    }
    recipes = read_recipes(groups, rows, items, buildings)
    somersloop = next(row for row in groups["FGPowerShardDescriptor"] if row["mPowerShardType"] == "PST_ProductionBoost")
    modifiers = {
        "powerShardItem": "Desc_CrystalShard_C",
        "somersloopItem": somersloop["ClassName"],
        "clockBonusPerPowerShard": number(rows["Desc_CrystalShard_C"], "mExtraPotential"),
        "defaultPowerShardSlots": 3,
        "somersloopBaseOutputBonus": number(somersloop, "mExtraProductionBoost"),
        "clockPowerExponent": number(rows["Build_ConstructorMk1_C"], "mPowerConsumptionExponent"),
        "somersloopPowerExponent": number(rows["Build_ConstructorMk1_C"], "mProductionBoostPowerConsumptionExponent"),
        "clockSource": WIKI + "Clock_speed",
        "amplificationSource": WIKI + "Production_amplifier",
    }
    machines, extraction, logistics, generators = read_factory(groups, rows, items, modifiers)
    schematics, research_trees = read_schematics(groups, items, recipes)
    return {
        "metadata": {
            "gameVersion": "1.2.3.1", "gameBuild": 495413, "dataAsOf": "2026-06-25",
            "source": SOURCE, "sourceSha256": SOURCE_SHA256,
            "localizationAsOf": "2026-12-08",
        },
        "items": items, "buildings": buildings, "recipes": recipes, "machines": machines,
        "extraction": extraction, "logistics": logistics, "generators": generators,
        "schematics": schematics, "researchTrees": research_trees, "phases": phases(),
        "systemFlags": SYSTEM_FLAGS, "modifiers": modifiers,
    }


def check_save(path, data):
    report = json.loads(path.read_text("utf-8"))["progression"]
    sections = {
        "recipes": report["allAvailableRecipes"],
        "schematics": report["allPurchasedSchematics"],
        "researchTrees": [tree["id"] for tree in report["mamResearch"]["unlockedTrees"]],
        "phases": [path for mode in ("current", "target") if (path := report["spaceElevator"][mode + "PhasePath"])],
        "systemFlags": [flag for flag, unlocked in report["unlockFlags"].items() if unlocked],
    }
    missing_count = 0
    for section, paths in sections.items():
        keys = [path.rsplit(".", 1)[-1] for path in paths]
        missing = sorted(set(keys).difference(data[section]))
        missing_count += len(missing)
        print(f"{section}: {len(keys)} Einträge, {len(missing)} fehlend")
        for key in missing:
            print(f"  {key}")
    if missing_count:
        raise SystemExit(1)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="lokale Kopie des gepinnten Dumps")
    parser.add_argument("--check", action="store_true", help="Ausgabe vergleichen, ohne sie zu schreiben")
    parser.add_argument("--check-save", type=Path, help="Spielstandbericht mit --include-unlock-ids prüfen")
    args = parser.parse_args()
    data = build_data(load_source(args.source))
    if args.check_save:
        check_save(args.check_save, data)
    raw = json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    formatted = subprocess.run(
        ["pnpm", "exec", "biome", "format", "--stdin-file-path", str(OUTPUT.relative_to(ROOT))],
        cwd=ROOT, input=raw.encode("utf-8"), capture_output=True, check=True,
    ).stdout
    subprocess.run(
        ["node", "--input-type=module", "-e",
         "import { readFileSync } from 'node:fs';"
         "import { gameDataSchema } from './packages/shared/src/gamedata/schema.ts';"
         "gameDataSchema.parse(JSON.parse(readFileSync(0, 'utf8')));"],
        cwd=ROOT, input=formatted, check=True,
    )
    if args.check:
        if OUTPUT.read_bytes() != formatted:
            raise SystemExit(f"Generierte Daten weichen ab: {OUTPUT.relative_to(ROOT)}")
    else:
        OUTPUT.write_bytes(formatted)


if __name__ == "__main__":
    main()
