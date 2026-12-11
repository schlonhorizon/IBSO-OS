import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  WERK_IMAGE_MAX_BYTES,
  type Werk,
  type WerkImageType,
  type WerkListQuery,
  type WerkOutput,
  werkStatusSchema,
} from "@ibso/shared";
import { and, asc, eq, gte, isNull, type SQL, sql } from "drizzle-orm";
import type { AppDatabase } from "../../db/client.ts";
import { events, profiles } from "../../db/schema.ts";
import { werke } from "./schema.ts";

export class WerkeError extends Error {
  readonly status: 400 | 404 | 409 | 413;
  readonly code: string;

  constructor(status: 400 | 404 | 409 | 413, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type WerkRow = typeof werke.$inferSelect;

const imageExtensions: Record<WerkImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function mediaDirectory(dataDir: string) {
  return join(dataDir, "media", "werke");
}

/** Erkennt JPEG, PNG und WebP am Dateianfang, nie am Namen oder Header. */
export function detectImageType(bytes: Uint8Array): WerkImageType | null {
  const startsWith = (signature: readonly number[], offset = 0) =>
    signature.every((value, index) => bytes[offset + index] === value);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    startsWith([0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return "image/webp";
  }
  return null;
}

function toWerk(
  row: WerkRow,
  names: Map<number, { slug: string; name: string }>,
): Werk {
  const responsible =
    row.responsibleId === null ? undefined : names.get(row.responsibleId);
  const creator = row.createdBy === null ? undefined : names.get(row.createdBy);
  const parsed = werkStatusSchema.safeParse(row.status);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    status: parsed.success ? parsed.data : "geplant",
    responsible:
      row.responsibleId !== null && responsible
        ? {
            id: row.responsibleId,
            slug: responsible.slug,
            name: responsible.name,
          }
        : null,
    imageUrl: row.imageFile
      ? `/api/werke/${row.id}/image?v=${encodeURIComponent(row.updatedAt)}`
      : null,
    createdBy:
      row.createdBy !== null && creator
        ? { id: row.createdBy, name: creator.name }
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    archivedAt: row.archivedAt,
  };
}

function profileNames(db: AppDatabase) {
  return new Map(
    db
      .select({ id: profiles.id, slug: profiles.slug, name: profiles.name })
      .from(profiles)
      .all()
      .map((profile) => [profile.id, profile]),
  );
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export function listWerke(db: AppDatabase, query: WerkListQuery): Werk[] {
  const conditions: SQL[] = [];
  if (query.archived !== "include") conditions.push(isNull(werke.archivedAt));
  if (query.status) conditions.push(eq(werke.status, query.status));
  if (query.q) {
    // ESCAPE-Klausel, damit % und _ in der Suche wörtlich gelten.
    conditions.push(
      sql`${werke.name} LIKE ${`%${escapeLike(query.q)}%`} ESCAPE '\\'`,
    );
  }
  const rows = db
    .select()
    .from(werke)
    .where(and(...conditions))
    .orderBy(asc(werke.name), asc(werke.id))
    .all();
  const names = profileNames(db);
  return rows.map((row) => toWerk(row, names));
}

export function findRow(db: AppDatabase, id: number) {
  const row = db.select().from(werke).where(eq(werke.id, id)).get();
  if (!row) {
    throw new WerkeError(404, "werk_not_found", "Werk nicht gefunden.");
  }
  return row;
}

export function getWerk(db: AppDatabase, id: number): Werk {
  return toWerk(findRow(db, id), profileNames(db));
}

function assertResponsible(db: AppDatabase, id: number | null) {
  if (id === null) return;
  const exists = db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.id, id))
    .get();
  if (!exists) {
    throw new WerkeError(
      400,
      "responsible_not_found",
      "Der gewählte Verantwortliche existiert nicht.",
    );
  }
}

export function createWerk(
  db: AppDatabase,
  input: WerkOutput,
  actorId: number,
) {
  assertResponsible(db, input.responsibleId);
  const row = db
    .insert(werke)
    .values({
      name: input.name,
      description: input.description,
      status: input.status,
      responsibleId: input.responsibleId,
      createdBy: actorId,
    })
    .returning()
    .get();
  return toWerk(row, profileNames(db));
}

const now = () => new Date().toISOString();

export function updateWerk(db: AppDatabase, id: number, input: WerkOutput) {
  findRow(db, id);
  assertResponsible(db, input.responsibleId);
  const row = db
    .update(werke)
    .set({
      name: input.name,
      description: input.description,
      status: input.status,
      responsibleId: input.responsibleId,
      updatedAt: now(),
    })
    .where(eq(werke.id, id))
    .returning()
    .get();
  return toWerk(row, profileNames(db));
}

/**
 * Wurde das Werk schon einmal amtlich in Betrieb genommen? Maßgeblich ist das
 * Ereignisprotokoll: Auch eine vom Admin aus dem Feed gelöschte Meldung gilt
 * (über den Audit-Eintrag `feed.activity_deleted`) weiter als erfolgt.
 */
export function wasCommissioned(db: AppDatabase, werkId: number) {
  const direct = db
    .select({ id: events.id })
    .from(events)
    .where(
      and(
        eq(events.type, "werk.commissioned"),
        eq(events.subjectType, "werk"),
        eq(events.subjectId, werkId),
      ),
    )
    .get();
  if (direct) return true;
  return db
    .select({ data: events.data })
    .from(events)
    .where(eq(events.type, "feed.activity_deleted"))
    .all()
    .some(
      ({ data }) =>
        data.deletedType === "werk.commissioned" &&
        data.deletedSubjectId === werkId,
    );
}

export interface RecentCommissioning {
  werkId: number;
  werkName: string;
  /** Name des Verantwortlichen, sonst der Person, die den Wechsel ausgelöst hat. */
  employeeName: string;
  /** Zeitpunkt der tatsächlichen Inbetriebnahme (Ereignisprotokoll, nie `updatedAt`). */
  at: string;
}

/**
 * Inbetriebnahmen der letzten Stunden für die Daten-Tafel „Neu in Betrieb“.
 * Maßgeblich ist der Zeitstempel des Ereignisses `werk.commissioned`; Werke,
 * die es nicht mehr gibt, archiviert oder nicht mehr in Betrieb sind, fehlen.
 */
export function listRecentCommissionings(
  db: AppDatabase,
  withinHours: number,
  nowMs = Date.now(),
): RecentCommissioning[] {
  const since = new Date(nowMs - withinHours * 3_600_000).toISOString();
  const names = profileNames(db);
  const result: RecentCommissioning[] = [];
  const rows = db
    .select()
    .from(events)
    .where(
      and(eq(events.type, "werk.commissioned"), gte(events.createdAt, since)),
    )
    .orderBy(asc(events.createdAt), asc(events.id))
    .all();
  for (const event of rows) {
    if (event.subjectType !== "werk" || event.subjectId === null) continue;
    const row = db
      .select()
      .from(werke)
      .where(eq(werke.id, event.subjectId))
      .get();
    if (!row || row.archivedAt !== null || row.status !== "in_betrieb")
      continue;
    const responsibleId =
      typeof event.data.responsibleId === "number"
        ? event.data.responsibleId
        : event.actorId;
    const employee =
      responsibleId === null ? undefined : names.get(responsibleId);
    if (!employee) continue;
    result.push({
      werkId: row.id,
      werkName: row.name,
      employeeName: employee.name,
      at: event.createdAt,
    });
  }
  return result.reverse();
}

export function setArchived(db: AppDatabase, id: number, archived: boolean) {
  findRow(db, id);
  const stamp = now();
  const row = db
    .update(werke)
    .set({ archivedAt: archived ? stamp : null, updatedAt: stamp })
    .where(eq(werke.id, id))
    .returning()
    .get();
  return toWerk(row, profileNames(db));
}

export async function storeImage(
  db: AppDatabase,
  dataDir: string,
  id: number,
  file: File,
) {
  const existing = findRow(db, id);
  if (file.size === 0) {
    throw new WerkeError(400, "image_empty", "Die Datei ist leer.");
  }
  if (file.size > WERK_IMAGE_MAX_BYTES) {
    throw new WerkeError(
      413,
      "image_too_large",
      "Das Titelbild darf höchstens 5 MB groß sein.",
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) {
    throw new WerkeError(
      400,
      "image_type_invalid",
      "Nur JPEG-, PNG- und WebP-Bilder sind zulässig.",
    );
  }
  const directory = mediaDirectory(dataDir);
  await mkdir(directory, { recursive: true });
  const fileName = `${randomUUID()}.${imageExtensions[type]}`;
  const target = join(directory, fileName);
  const temporary = `${target}.tmp`;
  await writeFile(temporary, bytes, { flag: "wx" });
  await rename(temporary, target);
  let row: WerkRow;
  try {
    row = db
      .update(werke)
      .set({ imageFile: fileName, imageType: type, updatedAt: now() })
      .where(eq(werke.id, id))
      .returning()
      .get();
  } catch (error) {
    await rm(target, { force: true });
    throw error;
  }
  if (existing.imageFile) {
    await rm(join(directory, existing.imageFile), { force: true });
  }
  return toWerk(row, profileNames(db));
}

export async function readImage(db: AppDatabase, dataDir: string, id: number) {
  const row = findRow(db, id);
  const notFound = new WerkeError(
    404,
    "image_not_found",
    "Für dieses Werk ist kein Titelbild hinterlegt.",
  );
  if (!row.imageFile || !row.imageType) throw notFound;
  try {
    const bytes = await readFile(join(mediaDirectory(dataDir), row.imageFile));
    return { bytes, type: row.imageType };
  } catch {
    throw notFound;
  }
}
