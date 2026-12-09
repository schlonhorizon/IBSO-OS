import {
  type ProgressChange,
  type ProgressSource,
  progressCatalog,
  upgradePlanInput,
} from "@ibso/shared/planer";
import type { SaveSnapshot } from "@ibso/shared/savegame";
import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { gameProgress, plans, saveState } from "./schema.ts";

export function setProgress(
  db: Pick<AppDatabase, "insert">,
  change: ProgressChange,
  updatedBy: number,
  source: ProgressSource,
) {
  const values = {
    gameId: change.gameId,
    enabled:
      change.category === "phase" ? change.gameId !== null : change.enabled,
    updatedBy,
    updatedAt: new Date().toISOString(),
    source,
  };
  return db
    .insert(gameProgress)
    .values({
      ...values,
      category: change.category,
      entryKey: change.category === "phase" ? "phase" : change.gameId,
    })
    .onConflictDoUpdate({
      target: [gameProgress.category, gameProgress.entryKey],
      set: values,
    })
    .returning()
    .get();
}

export function readProgress(db: AppDatabase) {
  const lastUpload = db
    .select({
      id: saveState.archiveId,
      uploaderName: profiles.name,
      uploadedAt: saveState.uploadedAt,
      snapshot: saveState.snapshot,
    })
    .from(saveState)
    .innerJoin(profiles, eq(saveState.uploadedBy, profiles.id))
    .where(eq(saveState.id, 1))
    .get();
  return { entries: db.select().from(gameProgress).all(), lastUpload };
}

function applySnapshot(
  db: Pick<AppDatabase, "select" | "insert" | "delete">,
  snapshot: SaveSnapshot,
  profileId: number,
) {
  const manual = db
    .select()
    .from(gameProgress)
    .where(eq(gameProgress.source, "manuell"))
    .all();
  db.delete(gameProgress).where(eq(gameProgress.source, "spielstand")).run();

  if (
    snapshot.phase !== null &&
    !manual.some((entry) => entry.category === "phase")
  ) {
    setProgress(
      db,
      { category: "phase", gameId: snapshot.phase },
      profileId,
      "spielstand",
    );
  }
  const categories = {
    hub: snapshot.hubMilestones,
    mam: snapshot.mamNodes,
    alternate: snapshot.alternateRecipes,
  };
  for (const category of ["hub", "mam", "alternate"] as const) {
    const imported = new Set(categories[category]);
    const manualIds = new Set(
      manual
        .filter((entry) => entry.category === category)
        .map((entry) => entry.gameId),
    );
    for (const gameId of progressCatalog[category]) {
      if (imported.has(gameId) && !manualIds.has(gameId)) {
        setProgress(
          db,
          { category, gameId, enabled: true },
          profileId,
          "spielstand",
        );
      }
    }
  }
}

export function applyNewSave(
  db: AppDatabase,
  input: {
    archiveId: number;
    uploadedAt: string;
    uploadedBy: number;
    snapshot: SaveSnapshot;
  },
) {
  const previous = db
    .select({ savedAt: saveState.savedAt })
    .from(saveState)
    .where(eq(saveState.id, 1))
    .get();
  const savedAt = new Date(input.snapshot.saveDateTime).toISOString();
  if (previous && Date.parse(previous.savedAt) >= Date.parse(savedAt)) return;

  applySnapshot(db, input.snapshot, input.uploadedBy);
  const values = { ...input, savedAt };
  db.insert(saveState)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: saveState.id, set: values })
    .run();
}

export function selectSave(
  db: AppDatabase,
  input: { archiveId: number; selectedBy: number; snapshot: SaveSnapshot },
) {
  applySnapshot(db, input.snapshot, input.selectedBy);
  const values = {
    archiveId: input.archiveId,
    uploadedBy: input.selectedBy,
    uploadedAt: new Date().toISOString(),
    savedAt: new Date(input.snapshot.saveDateTime).toISOString(),
    snapshot: input.snapshot,
  };
  db.insert(saveState)
    .values({ id: 1, ...values })
    .onConflictDoUpdate({ target: saveState.id, set: values })
    .run();
}

export function reconcileSave(db: AppDatabase, profileId: number) {
  const state = db.select().from(saveState).where(eq(saveState.id, 1)).get();
  if (!state) return;
  applySnapshot(db, state.snapshot, profileId);
  return state.archiveId;
}

const planFields = {
  id: plans.id,
  name: plans.name,
  createdBy: plans.createdBy,
  creatorName: profiles.name,
  createdAt: plans.createdAt,
  totals: plans.totals,
};

export function listPlans(db: AppDatabase) {
  return db
    .select(planFields)
    .from(plans)
    .innerJoin(profiles, eq(plans.createdBy, profiles.id))
    .orderBy(desc(plans.id))
    .all();
}

export function readPlan(db: AppDatabase, id: number) {
  const plan = db
    .select({ ...planFields, input: plans.input, progress: plans.progress })
    .from(plans)
    .innerJoin(profiles, eq(plans.createdBy, profiles.id))
    .where(eq(plans.id, id))
    .get();
  return plan && { ...plan, input: upgradePlanInput(plan.input) };
}
