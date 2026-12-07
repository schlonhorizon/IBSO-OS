import { applyMigrations, openDatabase } from "../src/db/client.ts";

export function createTestDatabase() {
  const database = openDatabase(":memory:");
  try {
    applyMigrations(database.db);
    return database;
  } catch (error) {
    database.sqlite.close();
    throw error;
  }
}
