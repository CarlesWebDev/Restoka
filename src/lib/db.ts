import { Pool } from "pg";

// One pool per server instance. DATABASE_URL is Neon's pooled connection string.
const globalForDb = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForDb.pool ?? new Pool({ connectionString: process.env.DATABASE_URL });

// next dev reloads modules on every edit, so reuse the pool instead of leaking one.
if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;
