import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { eq, ne, or, isNull, sql } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { InsertUser, users } from "../drizzle/schema";
import * as schema from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: LibSQLDatabase<typeof schema> | null = null;

function findMigrationsFolder() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [
    path.resolve(here, "../drizzle"),
    path.resolve(here, "../../drizzle"),
    path.resolve(process.cwd(), "drizzle"),
  ]) {
    if (fs.existsSync(path.join(candidate, "meta", "_journal.json")))
      return candidate;
  }
  throw new Error("SQLite migrations folder not found (run pnpm db:generate)");
}

// Opens (and creates, if needed) the SQLite file and applies pending migrations.
export async function openDatabase(file: string) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const client = createClient({
    url: file === ":memory:" ? ":memory:" : `file:${path.resolve(file)}`,
  });
  await client.execute("PRAGMA foreign_keys = ON");
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: findMigrationsFolder() });
  return db;
}

let _opening: Promise<LibSQLDatabase<typeof schema> | null> | null = null;

// Concurrent first requests share one open+migrate, so they cannot race each other.
export async function getDb() {
  if (_db) return _db;
  if (!_opening) {
    _opening = openDatabase(ENV.databasePath)
      .then(db => (_db = db))
      .catch(error => {
        console.warn("[Database] Failed to open SQLite database:", error);
        return null;
      })
      .finally(() => {
        _opening = null;
      });
  }
  return _opening;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  for (const field of ["name", "email", "loginMethod", "username", "passwordHash"] as const) {
    const value = user[field];
    if (value === undefined) continue;
    values[field] = value ?? null;
    updateSet[field] = value ?? null;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (ENV.ownerOpenId && user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  } else {
    // The first real account in an empty database becomes admin (seeded demo users do not count).
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(or(isNull(users.loginMethod), ne(users.loginMethod, "demo")));
    if (Number(count) === 0) values.role = "admin";
  }

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.openId, set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return rows[0];
}

export async function getUserByUsername(username: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(users).where(eq(users.username, username)).limit(1);
  return rows[0];
}
