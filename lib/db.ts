import { Pool, type PoolClient } from "pg";

function makePool(max: number) {
  const p = new Pool({
    connectionString: process.env.DATABASE_URL,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000, // fail with an error rather than hang when swamped
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 15_000, // never leave the seat lock held
  });
  // Without a listener, a dropped idle connection is an unhandled error and ends the server.
  p.on("error", (e) => console.error("Database connection dropped:", e.message));
  return p;
}

// Next reloads modules in dev, so stash the pools on globalThis.
const g = globalThis as unknown as { _pool?: Pool; _txPool?: Pool };

/** Reads and gate scans. */
export const pool = (g._pool ??= makePool(10));

/**
 * Sales take turns on a lock, so a rush of buyers queues up here. They get their own few
 * connections: a queue at the box office must never hold up the gate or the public pages.
 */
const txPool = (g._txPool ??= makePool(5));

export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool.query(text, params);
  return res.rows as T[];
}

export async function one<T = any>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/** Runs fn inside a transaction, rolling back on any throw. */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await txPool.connect();
  let broken: Error | undefined;
  const onError = (e: Error) => { broken = e; };
  client.on("error", onError); // the pool only listens while a connection is idle
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch((r: Error) => { broken = r; });
    throw e;
  } finally {
    client.off("error", onError);
    client.release(broken); // a broken connection is thrown away, not reused
  }
}
