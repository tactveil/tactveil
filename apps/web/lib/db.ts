import "server-only";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/**
 * Minimal SQL adapter: PostgreSQL via `postgres` when DATABASE_URL is set, otherwise an
 * embedded PostgreSQL (PGlite, same SQL dialect) persisted under .data/ for zero-setup dev.
 * All writes that must be atomic are single statements (DELETE/UPDATE ... RETURNING,
 * INSERT ... ON CONFLICT DO NOTHING RETURNING), so no cross-statement transactions are needed.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs fn in one transaction. */
  tx<T>(fn: (q: Db) => Promise<T>): Promise<T>;
}

// JSON is passed as text and cast in SQL ($n::text::jsonb): postgres.js would otherwise encode a string param twice.
const SCHEMA = readFileSync(path.join(process.cwd(), "lib", "schema.sql"), "utf8");

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      prepare: true,
      // Optional fields arrive as undefined; store them as NULL, as the embedded PGlite does in development.
      transform: { undefined: null },
      // The idempotent schema (CREATE ... IF NOT EXISTS) emits a notice per object on every cold start.
      onnotice: () => {},
    });
    await sql.unsafe(SCHEMA);
    const wrap = (s: typeof sql): Db => ({
      query: (q, p = []) => s.unsafe(q, p as never[]) as never,
      tx: (fn) => sql.begin((t) => fn(wrap(t as unknown as typeof sql))) as never,
    });
    return wrap(sql);
  }
  if (process.env.NODE_ENV === "production" && process.env.TACTVEIL_ALLOW_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is required in production (set TACTVEIL_ALLOW_EMBEDDED_DB=1 to override for single-node demos)");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (dir !== "memory://") mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await pg.exec(SCHEMA);
  const db: Db = {
    query: async (q, p = []) => (await pg.query(q, p)).rows as never,
    tx: (fn) =>
      pg.transaction((t) => {
        const inner: Db = { query: async (q, p = []) => (await t.query(q, p)).rows as never, tx: (f) => f(inner) };
        return fn(inner);
      }),
  };
  return db;
}

const g = globalThis as unknown as { __tactveilDb?: Promise<Db> };

export function db(): Promise<Db> {
  g.__tactveilDb ??= connect().catch((e) => {
    g.__tactveilDb = undefined;
    throw e;
  });
  return g.__tactveilDb;
}

export async function one<T>(sql: string, params?: unknown[]): Promise<T | null> {
  const rows = await (await db()).query<T>(sql, params);
  return rows[0] ?? null;
}

export async function many<T>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}

/**
 * Serializes work on one key across all instances (Postgres advisory lock, released at commit).
 * Used where a read-compute-write sequence must not interleave: group roots, issuer keys.
 */
export async function withLock<T>(key: string, fn: (q: Db) => Promise<T>): Promise<T> {
  return (await db()).tx(async (q) => {
    await q.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [key]);
    return fn(q);
  });
}
