import {
  type ProgressChange,
  type ProgressSource,
  progressCatalog,
  type SaveImport,
  upgradePlanInput,
} from "@ibso/shared/planer";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { gameProgress, plans, saveUploads } from "./schema.ts";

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

function latestUpload(db: Pick<AppDatabase, "select">) {
  return db
    .select({
      id: saveUploads.id,
      uploaderName: profiles.name,
      uploadedAt: saveUploads.uploadedAt,
      snapshot: saveUploads.snapshot,
    })
    .from(saveUploads)
    .innerJoin(profiles, eq(saveUploads.uploadedBy, profiles.id))
    .orderBy(desc(saveUploads.id))
    .limit(1)
    .get();
}

export function readProgress(db: AppDatabase) {
  return {
    entries: db.select().from(gameProgress).all(),
    lastUpload: latestUpload(db),
  };
}

export function importSave(
  db: AppDatabase,
  { snapshot, reconcile, confirmedUploadId }: SaveImport,
  profileId: number,
) {
  return db.transaction(
    (tx) => {
      const lastUpload = latestUpload(tx);
      if (
        lastUpload &&
        Date.parse(snapshot.saveDateTime) <
          Date.parse(lastUpload.snapshot.saveDateTime) &&
        confirmedUploadId !== lastUpload.id
      ) {
        return { status: "older" as const, lastUpload };
      }

      const imported = {
        hub: new Set(snapshot.hubMilestones),
        mam: new Set(snapshot.mamNodes),
        alternate: new Set(snapshot.alternateRecipes),
      };
      const obsolete = tx
        .select()
        .from(gameProgress)
        .all()
        .filter(
          (entry) =>
            entry.category !== "phase" &&
            entry.gameId !== null &&
            !imported[entry.category].has(entry.gameId) &&
            (reconcile || entry.source === "spielstand"),
        );
      if (obsolete.length) {
        tx.delete(gameProgress)
          .where(
            inArray(
              gameProgress.id,
              obsolete.map((entry) => entry.id),
            ),
          )
          .run();
      }

      if (snapshot.phase !== null) {
        setProgress(
          tx,
          { category: "phase", gameId: snapshot.phase },
          profileId,
          "spielstand",
        );
      } else if (reconcile) {
        setProgress(
          tx,
          { category: "phase", gameId: null },
          profileId,
          "spielstand",
        );
      }
      for (const category of ["hub", "mam", "alternate"] as const) {
        for (const gameId of progressCatalog[category]) {
          if (imported[category].has(gameId)) {
            const existing = tx
              .select()
              .from(gameProgress)
              .where(
                and(
                  eq(gameProgress.category, category),
                  eq(gameProgress.gameId, gameId),
                ),
              )
              .get();
            setProgress(
              tx,
              { category, gameId, enabled: true },
              profileId,
              existing?.enabled && existing.source === "manuell"
                ? "manuell"
                : "spielstand",
            );
          }
        }
      }

      const { id } = tx
        .insert(saveUploads)
        .values({ snapshot, uploadedBy: profileId })
        .returning({ id: saveUploads.id })
        .get();
      return { status: "imported" as const, id };
    },
    { behavior: "immediate" },
  );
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
