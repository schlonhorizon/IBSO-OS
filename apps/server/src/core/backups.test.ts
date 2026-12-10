import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initializeDatabase } from "../db/client.ts";
import { profiles } from "../db/schema.ts";
import { createBackup, scheduleDailyBackups } from "./backups.ts";

const dayMs = 24 * 60 * 60 * 1000;
let dataDir: string;

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), "ibso-os-issue-2-"));
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(dataDir, { recursive: true, force: true });
});

it("sichert die vorhandene Datenbank vor der ersten Migration", () => {
  const existing = new Database(join(dataDir, "ibso.db"));
  existing.exec(
    "CREATE TABLE retained (value TEXT); INSERT INTO retained VALUES ('vorhanden');",
  );
  existing.close();

  const { sqlite, db } = initializeDatabase(dataDir);
  try {
    expect(sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(db.select().from(profiles).all()).toHaveLength(5);
    const backupDir = join(dataDir, "backups");
    const files = readdirSync(backupDir);
    expect(files).toHaveLength(1);
    const backup = new Database(join(backupDir, files[0]), { readonly: true });
    try {
      expect(backup.prepare("SELECT value FROM retained").get()).toEqual({
        value: "vorhanden",
      });
      expect(
        backup
          .prepare("SELECT name FROM sqlite_master WHERE name = 'profiles'")
          .get(),
      ).toBeUndefined();
    } finally {
      backup.close();
    }
  } finally {
    sqlite.close();
  }
});

it("sichert WAL-Änderungen und löscht Sicherungen nach 14 Tagen", () => {
  const { sqlite, db } = initializeDatabase(dataDir);
  try {
    const expired = createBackup(sqlite, dataDir);
    const old = new Date(Date.now() - 15 * dayMs);
    utimesSync(expired, old, old);
    const unrelated = join(dataDir, "backups", "andere.db");
    writeFileSync(unrelated, "");
    utimesSync(unrelated, old, old);

    db.update(profiles)
      .set({ name: "Thomas" })
      .where(eq(profiles.slug, "tom"))
      .run();
    const current = createBackup(sqlite, dataDir);
    expect(readdirSync(join(dataDir, "backups")).sort()).toEqual([
      "andere.db",
      basename(current),
    ]);
    const restored = new Database(current, { readonly: true });
    try {
      expect(
        restored.prepare("SELECT name FROM profiles WHERE slug = 'tom'").get(),
      ).toEqual({ name: "Thomas" });
    } finally {
      restored.close();
    }
  } finally {
    sqlite.close();
  }

  const restarted = initializeDatabase(dataDir);
  try {
    const stored = restarted.db
      .select()
      .from(profiles)
      .where(eq(profiles.slug, "tom"))
      .get();
    expect(stored?.name).toBe("Thomas");
    expect(restarted.db.select().from(profiles).all()).toHaveLength(5);
  } finally {
    restarted.sqlite.close();
  }
});

it("erstellt nach je 24 Stunden eine Sicherung", () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const { sqlite } = initializeDatabase(dataDir);
  const timer = scheduleDailyBackups(sqlite, dataDir);
  const backupDir = join(dataDir, "backups");

  try {
    vi.advanceTimersByTime(dayMs - 1);
    expect(readdirSync(dataDir)).not.toContain("backups");
    vi.advanceTimersByTime(1);
    expect(readdirSync(backupDir)).toHaveLength(1);
    vi.advanceTimersByTime(dayMs);
    expect(readdirSync(backupDir)).toHaveLength(2);
  } finally {
    clearInterval(timer);
    sqlite.close();
  }
});

it("sichert die Bilder mit demselben Zeitstempel und räumt sie mit auf", () => {
  const { sqlite } = initializeDatabase(dataDir);
  try {
    const mediaDir = join(dataDir, "media", "werke");
    mkdirSync(mediaDir, { recursive: true });
    writeFileSync(join(mediaDir, "titel.webp"), "bild-eins");

    const first = createBackup(sqlite, dataDir);
    const firstMedia = `${first.slice(0, -".db".length)}.media`;
    expect(readFileSync(join(firstMedia, "werke", "titel.webp"), "utf8")).toBe(
      "bild-eins",
    );

    const old = new Date(Date.now() - 15 * dayMs);
    utimesSync(firstMedia, old, old);
    utimesSync(first, old, old);
    writeFileSync(join(mediaDir, "titel.webp"), "bild-zwei");

    const second = createBackup(sqlite, dataDir);
    const secondMedia = `${second.slice(0, -".db".length)}.media`;
    expect(readdirSync(join(dataDir, "backups")).sort()).toEqual(
      [basename(second), basename(secondMedia)].sort(),
    );
    expect(readFileSync(join(secondMedia, "werke", "titel.webp"), "utf8")).toBe(
      "bild-zwei",
    );
  } finally {
    sqlite.close();
  }
});
