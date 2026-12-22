import { pool } from "./db";

// Returns the user's cafe and creates an empty one on first use. A page can send
// several first requests at once; user_id is unique, so the later inserts do
// nothing and every request reads the same cafe.
export async function ensureCafe(user: { id: string }): Promise<string> {
  const { rows } = await pool.query(
    `WITH created AS (
       INSERT INTO cafes (user_id, name) VALUES ($1, 'Kafe Saya')
       ON CONFLICT (user_id) DO NOTHING RETURNING id
     )
     SELECT id FROM created UNION ALL SELECT id FROM cafes WHERE user_id = $1`,
    [user.id],
  );
  return rows[0].id;
}
