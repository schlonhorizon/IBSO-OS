import {
  type AuthorProfile,
  type CreateNormInput,
  type CreateSeriesInput,
  defaultBlueprintName,
  formatIbsoId,
  type Group,
  type NextNumber,
  type Norm,
  type NormenExport,
  type Series,
  seriesOf,
  type UpdateSeriesInput,
} from "@ibso/shared";
import { and, asc, count, eq, gt, lt, max } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { profiles } from "../../db/schema.ts";
import { groups, normenMeta, norms, series } from "./schema.ts";

export type NormenErrorStatus = 400 | 404 | 409;

export class NormenError extends Error {
  readonly status: NormenErrorStatus;
  readonly code: string;

  constructor(status: NormenErrorStatus, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type DbOrTx = Pick<
  AppDatabase,
  "select" | "selectDistinct" | "insert" | "update" | "delete"
>;

const INITIAL_SERIES: ReadonlyArray<{ code: number; title: string }> = [
  { code: 1000, title: "Bauplangrundlagen" },
  { code: 1100, title: "Grdl. Resourcen Norminisierung" },
  { code: 1200, title: "Erw. Resourcen Norminisierung" },
  { code: 2100, title: "Güter und Personal" },
];

const INITIAL_SERIES_SEED_KEY = "initial_series_seeded";

export function seedInitialSeries(db: AppDatabase) {
  db.transaction((tx) => {
    const seeded = tx
      .select({ key: normenMeta.key })
      .from(normenMeta)
      .where(eq(normenMeta.key, INITIAL_SERIES_SEED_KEY))
      .get();
    if (seeded) {
      return;
    }

    const existingGroups = tx.select({ value: count() }).from(groups).get();
    const existingSeries = tx.select({ value: count() }).from(series).get();
    const existingNorms = tx.select({ value: count() }).from(norms).get();

    if (
      (existingGroups?.value ?? 0) === 0 &&
      (existingSeries?.value ?? 0) === 0 &&
      (existingNorms?.value ?? 0) === 0
    ) {
      tx.insert(series)
        .values(
          INITIAL_SERIES.map((item) => ({
            code: item.code,
            title: item.title,
            createdByName: "IBSO",
          })),
        )
        .onConflictDoNothing({ target: series.code })
        .run();
    }

    tx.insert(normenMeta)
      .values({
        key: INITIAL_SERIES_SEED_KEY,
        value: new Date().toISOString(),
      })
      .onConflictDoNothing({ target: normenMeta.key })
      .run();
  });
}

export function listAuthors(db: DbOrTx): AuthorProfile[] {
  return db
    .select({
      id: profiles.id,
      slug: profiles.slug,
      name: profiles.name,
      photo: profiles.photo,
      isFun: profiles.isFun,
    })
    .from(profiles)
    .orderBy(asc(profiles.id))
    .all();
}

function loadAuthorMap(db: DbOrTx): Map<number, AuthorProfile> {
  return new Map(listAuthors(db).map((author) => [author.id, author]));
}

export function assertProfileExists(db: DbOrTx, profileId: number) {
  const found = db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .get();
  if (!found) {
    throw new NormenError(400, "profile_not_found", "Profil nicht gefunden.");
  }
}

export function nextFreeNumber(db: DbOrTx, seriesCode: number): number | null {
  const rows = db
    .selectDistinct({ number: norms.number })
    .from(norms)
    .where(
      and(gt(norms.number, seriesCode), lt(norms.number, seriesCode + 100)),
    )
    .all();
  const used = new Set(rows.map((row) => row.number));
  for (
    let candidate = seriesCode + 1;
    candidate < seriesCode + 100;
    candidate++
  ) {
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function nextFreePart(db: DbOrTx, number: number): number {
  const row = db
    .select({ maxPart: max(norms.part) })
    .from(norms)
    .where(eq(norms.number, number))
    .get();
  return (row?.maxPart ?? 0) + 1;
}

function hydrateNorm(
  row: typeof norms.$inferSelect,
  authorMap: Map<number, AuthorProfile>,
): Norm {
  return {
    id: row.id,
    number: row.number,
    part: row.part,
    ibsoId: formatIbsoId(row.number, row.part),
    seriesCode: row.seriesCode,
    title: row.title,
    blueprintName: row.blueprintName,
    description: row.description,
    tags: row.tags,
    createdById: row.createdById,
    createdByName: row.createdByName,
    createdBy: row.createdById
      ? (authorMap.get(row.createdById) ?? null)
      : null,
    createdAt: row.createdAt,
    updatedById: row.updatedById,
    updatedByName: row.updatedByName,
    updatedBy: row.updatedById
      ? (authorMap.get(row.updatedById) ?? null)
      : null,
    updatedAt: row.updatedAt,
  };
}

function hydrateSeries(
  row: typeof series.$inferSelect,
  db: DbOrTx,
  authorMap: Map<number, AuthorProfile>,
  normCount: number,
): Series {
  return {
    code: row.code,
    title: row.title,
    description: row.description,
    createdById: row.createdById,
    createdByName: row.createdByName,
    createdBy: row.createdById
      ? (authorMap.get(row.createdById) ?? null)
      : null,
    createdAt: row.createdAt,
    normCount,
    nextNumber: nextFreeNumber(db, row.code),
  };
}

export function listGroups(db: DbOrTx): Group[] {
  return db.select().from(groups).orderBy(asc(groups.code)).all();
}

export function renameGroup(
  db: AppDatabase,
  code: number,
  rawTitle: string,
): { group: Group; previousTitle: string } {
  if (
    !Number.isInteger(code) ||
    code < 1000 ||
    code > 9000 ||
    code % 1000 !== 0
  ) {
    throw new NormenError(
      400,
      "invalid_group_code",
      "Hauptgruppe muss ein Tausender zwischen 1000 und 9000 sein.",
    );
  }

  const title = rawTitle.trim().slice(0, 200);
  const existing = db.select().from(groups).where(eq(groups.code, code)).get();
  const previousTitle = existing?.title ?? "";

  if (!title) {
    db.delete(groups).where(eq(groups.code, code)).run();
  } else {
    db.insert(groups)
      .values({ code, title })
      .onConflictDoUpdate({
        target: groups.code,
        set: { title },
      })
      .run();
  }

  return { group: { code, title }, previousTitle };
}

export function listSeries(db: DbOrTx): Series[] {
  const rows = db.select().from(series).orderBy(asc(series.code)).all();
  const authorMap = loadAuthorMap(db);
  const countRows = db
    .select({ seriesCode: norms.seriesCode, total: count() })
    .from(norms)
    .groupBy(norms.seriesCode)
    .all();
  const countMap = new Map(
    countRows.map((item) => [item.seriesCode, item.total]),
  );

  return rows.map((row) =>
    hydrateSeries(row, db, authorMap, countMap.get(row.code) ?? 0),
  );
}

export function getSeriesByCode(db: DbOrTx, code: number): Series | null {
  const row = db.select().from(series).where(eq(series.code, code)).get();
  if (!row) {
    return null;
  }
  const authorMap = loadAuthorMap(db);
  const total =
    db
      .select({ value: count() })
      .from(norms)
      .where(eq(norms.seriesCode, code))
      .get()?.value ?? 0;
  return hydrateSeries(row, db, authorMap, total);
}

export function createSeries(
  db: AppDatabase,
  input: Required<Pick<CreateSeriesInput, "code" | "title">> & {
    description: string;
    createdById?: number | null;
    createdByName: string;
  },
  sessionProfileId: number | null,
): Series {
  const { code, title, description } = input;
  if (
    !Number.isInteger(code) ||
    code < 1000 ||
    code > 9900 ||
    code % 100 !== 0
  ) {
    throw new NormenError(
      400,
      "invalid_series_code",
      "Reihennummer muss ein Hunderter zwischen 1000 und 9900 sein (z. B. 2200).",
    );
  }

  const existing = db.select().from(series).where(eq(series.code, code)).get();
  if (existing) {
    throw new NormenError(
      409,
      "series_exists",
      `IBSO ${code} ist bereits vergeben.`,
    );
  }

  const createdById =
    input.createdById !== undefined ? input.createdById : sessionProfileId;
  if (createdById !== null) {
    assertProfileExists(db, createdById);
  }
  const createdByName = createdById !== null ? "" : input.createdByName;

  const inserted = db
    .insert(series)
    .values({
      code,
      title,
      description,
      createdById,
      createdByName,
    })
    .returning()
    .get();

  const authorMap = loadAuthorMap(db);
  return hydrateSeries(inserted, db, authorMap, 0);
}

export function updateSeries(
  db: AppDatabase,
  code: number,
  input: Required<Pick<UpdateSeriesInput, "title">> & { description: string },
): Series {
  const existing = db.select().from(series).where(eq(series.code, code)).get();
  if (!existing) {
    throw new NormenError(404, "series_not_found", "Reihe nicht gefunden.");
  }

  db.update(series)
    .set({
      title: input.title,
      description: input.description,
    })
    .where(eq(series.code, code))
    .run();

  const updated = getSeriesByCode(db, code);
  if (!updated) {
    throw new NormenError(404, "series_not_found", "Reihe nicht gefunden.");
  }
  return updated;
}

export function deleteSeries(db: AppDatabase, code: number): void {
  const existing = db.select().from(series).where(eq(series.code, code)).get();
  if (!existing) {
    throw new NormenError(404, "series_not_found", "Reihe nicht gefunden.");
  }

  const total =
    db
      .select({ value: count() })
      .from(norms)
      .where(eq(norms.seriesCode, code))
      .get()?.value ?? 0;
  if (total > 0) {
    throw new NormenError(
      409,
      "series_not_empty",
      "Reihe enthält noch Normen und kann nicht gelöscht werden.",
    );
  }

  db.delete(series).where(eq(series.code, code)).run();
}

export function listNorms(db: DbOrTx): Norm[] {
  const rows = db
    .select()
    .from(norms)
    .orderBy(asc(norms.number), asc(norms.part))
    .all();
  const authorMap = loadAuthorMap(db);
  return rows.map((row) => hydrateNorm(row, authorMap));
}

export function getNormById(db: DbOrTx, id: number): Norm {
  if (!Number.isInteger(id) || id <= 0) {
    throw new NormenError(404, "norm_not_found", "Norm nicht gefunden.");
  }
  const row = db.select().from(norms).where(eq(norms.id, id)).get();
  if (!row) {
    throw new NormenError(404, "norm_not_found", "Norm nicht gefunden.");
  }
  const authorMap = loadAuthorMap(db);
  return hydrateNorm(row, authorMap);
}

export function previewNextNumber(
  db: DbOrTx,
  query: { seriesCode?: number; partOf?: number },
): NextNumber {
  if (query.partOf !== undefined) {
    if (!Number.isInteger(query.partOf) || query.partOf <= 0) {
      throw new NormenError(400, "invalid_query", "Ungültige Normnummer.");
    }
    const base = db
      .select({ id: norms.id })
      .from(norms)
      .where(eq(norms.number, query.partOf))
      .get();
    if (!base) {
      throw new NormenError(
        404,
        "norm_not_found",
        `IBSO ${query.partOf} existiert noch nicht.`,
      );
    }
    const part = nextFreePart(db, query.partOf);
    return {
      number: query.partOf,
      part,
      ibsoId: formatIbsoId(query.partOf, part),
    };
  }

  if (query.seriesCode !== undefined) {
    if (!Number.isInteger(query.seriesCode) || query.seriesCode <= 0) {
      throw new NormenError(404, "series_not_found", "Reihe nicht gefunden.");
    }
    const found = db
      .select({ code: series.code })
      .from(series)
      .where(eq(series.code, query.seriesCode))
      .get();
    if (!found) {
      throw new NormenError(404, "series_not_found", "Reihe nicht gefunden.");
    }
    const number = nextFreeNumber(db, query.seriesCode);
    if (number === null) {
      throw new NormenError(
        409,
        "series_full",
        `Reihe IBSO ${query.seriesCode} ist voll (99 Normen).`,
      );
    }
    return {
      number,
      part: 0,
      ibsoId: formatIbsoId(number, 0),
    };
  }

  throw new NormenError(
    400,
    "invalid_query",
    "Bitte eine Reihe oder Basisnorm angeben.",
  );
}

export function createNorm(
  db: AppDatabase,
  input: Required<Pick<CreateNormInput, "title">> & {
    blueprintName: string;
    description: string;
    tags: string;
    seriesCode?: number;
    partOf?: number;
    number?: number;
    createdById?: number | null;
    createdByName: string;
  },
  sessionProfileId: number | null,
): Norm {
  const createdById =
    input.createdById !== undefined ? input.createdById : sessionProfileId;
  if (createdById !== null) {
    assertProfileExists(db, createdById);
  }
  const createdByName = createdById !== null ? "" : input.createdByName;

  const inserted = db.transaction(
    (tx) => {
      let assignedNumber: number;
      let assignedPart = 0;

      if (input.partOf !== undefined) {
        assignedNumber = input.partOf;
        const base = tx
          .select({ id: norms.id })
          .from(norms)
          .where(eq(norms.number, assignedNumber))
          .get();
        if (!base) {
          throw new NormenError(
            404,
            "norm_not_found",
            `IBSO ${assignedNumber} existiert noch nicht.`,
          );
        }
        assignedPart = nextFreePart(tx, assignedNumber);
      } else if (input.number !== undefined) {
        assignedNumber = input.number;
        const targetSeriesCode = seriesOf(assignedNumber);
        const seriesExists =
          Number.isInteger(assignedNumber) &&
          assignedNumber >= 1001 &&
          assignedNumber <= 9999 &&
          assignedNumber % 100 !== 0 &&
          Boolean(
            tx
              .select({ code: series.code })
              .from(series)
              .where(eq(series.code, targetSeriesCode))
              .get(),
          );
        if (!seriesExists) {
          throw new NormenError(
            400,
            "invalid_norm_number",
            "Wunschnummer muss in einer bestehenden Reihe liegen (z. B. 1105 in Reihe 1100).",
          );
        }
        const conflict = tx
          .select({ id: norms.id })
          .from(norms)
          .where(eq(norms.number, assignedNumber))
          .get();
        if (conflict) {
          throw new NormenError(
            409,
            "norm_number_taken",
            `IBSO ${assignedNumber} ist bereits vergeben.`,
          );
        }
      } else if (input.seriesCode !== undefined) {
        const found = tx
          .select({ code: series.code })
          .from(series)
          .where(eq(series.code, input.seriesCode))
          .get();
        if (!found) {
          throw new NormenError(
            400,
            "series_not_found",
            "Bitte eine Normreihe wählen.",
          );
        }
        const free = nextFreeNumber(tx, input.seriesCode);
        if (free === null) {
          throw new NormenError(
            409,
            "series_full",
            `Reihe IBSO ${input.seriesCode} ist voll (99 Normen).`,
          );
        }
        assignedNumber = free;
      } else {
        throw new NormenError(
          400,
          "missing_assignment_mode",
          "Bitte eine Normreihe, Basisnorm oder Wunschnummer angeben.",
        );
      }

      const assignedSeriesCode = seriesOf(assignedNumber);
      const blueprintName =
        input.blueprintName ||
        defaultBlueprintName(assignedNumber, assignedPart, input.title);

      try {
        return tx
          .insert(norms)
          .values({
            number: assignedNumber,
            part: assignedPart,
            seriesCode: assignedSeriesCode,
            title: input.title,
            blueprintName,
            description: input.description,
            tags: input.tags,
            createdById,
            createdByName,
            updatedById: createdById,
            updatedByName: createdByName,
          })
          .returning()
          .get();
      } catch (error) {
        if (String(error).includes("UNIQUE")) {
          throw new NormenError(
            409,
            "norm_number_taken",
            "Diese Nummer ist bereits vergeben.",
          );
        }
        throw error;
      }
    },
    { behavior: "immediate" },
  );

  const authorMap = loadAuthorMap(db);
  return hydrateNorm(inserted, authorMap);
}

export function updateNorm(
  db: AppDatabase,
  id: number,
  input: {
    title: string;
    blueprintName: string;
    description: string;
    tags: string;
    createdById?: number | null;
    createdByName?: string;
    updatedById?: number | null;
    updatedByName?: string;
  },
  sessionProfileId: number | null,
): Norm {
  if (!Number.isInteger(id) || id <= 0) {
    throw new NormenError(404, "norm_not_found", "Norm nicht gefunden.");
  }

  const existing = db.select().from(norms).where(eq(norms.id, id)).get();
  if (!existing) {
    throw new NormenError(404, "norm_not_found", "Norm nicht gefunden.");
  }

  let nextCreatedById = existing.createdById;
  let nextCreatedByName = existing.createdByName;
  if (input.createdById !== undefined) {
    if (input.createdById !== null) {
      assertProfileExists(db, input.createdById);
      nextCreatedById = input.createdById;
      nextCreatedByName = "";
    } else {
      nextCreatedById = null;
      nextCreatedByName = input.createdByName ?? "";
    }
  } else if (input.createdByName !== undefined) {
    nextCreatedByName = input.createdByName;
  }

  let nextUpdatedById: number | null = null;
  let nextUpdatedByName = "";
  if (input.updatedById !== undefined) {
    if (input.updatedById !== null) {
      assertProfileExists(db, input.updatedById);
      nextUpdatedById = input.updatedById;
      nextUpdatedByName = "";
    } else {
      nextUpdatedById = null;
      nextUpdatedByName = input.updatedByName ?? "";
    }
  } else if (sessionProfileId !== null) {
    nextUpdatedById = sessionProfileId;
    nextUpdatedByName = "";
  } else if (input.updatedByName !== undefined) {
    nextUpdatedById = null;
    nextUpdatedByName = input.updatedByName;
  }

  const updated = db
    .update(norms)
    .set({
      title: input.title,
      blueprintName: input.blueprintName,
      description: input.description,
      tags: input.tags,
      createdById: nextCreatedById,
      createdByName: nextCreatedByName,
      updatedById: nextUpdatedById,
      updatedByName: nextUpdatedByName,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(norms.id, id))
    .returning()
    .get();

  if (!updated) {
    throw new NormenError(404, "norm_not_found", "Norm nicht gefunden.");
  }

  const authorMap = loadAuthorMap(db);
  return hydrateNorm(updated, authorMap);
}

export function deleteNorm(db: AppDatabase, id: number): Norm {
  const existing = getNormById(db, id);
  db.delete(norms).where(eq(norms.id, id)).run();
  return existing;
}

export function buildExport(db: DbOrTx): NormenExport {
  return {
    exported_at: new Date().toISOString(),
    groups: listGroups(db),
    profiles: listAuthors(db),
    series: listSeries(db),
    norms: listNorms(db),
  };
}
