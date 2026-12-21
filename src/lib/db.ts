import { Pool, type PoolClient } from "pg";

// One pool per server instance. DATABASE_URL is Neon's pooled connection string.
const globalForDb = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForDb.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });

// next dev reloads modules on every edit, so reuse the pool instead of leaking one.
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

// Runs everything in one transaction: all of it is saved, or none of it.
export async function withTransaction<T>(run: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  let broken: Error | undefined;
  try {
    await db.query("BEGIN");
    const result = await run(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    // If even ROLLBACK fails, the connection is unusable: release drops it.
    await db.query("ROLLBACK").catch((rollbackError: Error) => (broken = rollbackError));
    throw error;
  } finally {
    db.release(broken);
  }
}
