import { pool } from "./db";

// Returns the user's cafe and creates an empty one on first use. A page can send
// several first requests at once. DO NOTHING would return no row to the ones that
// lose that race, and their snapshot does not see the winner's row either, so the
// insert touches the existing row to get its id back.
export async function ensureCafe(user: { id: string }): Promise<string> {
  const existing = await pool.query("SELECT id FROM cafes WHERE user_id = $1", [user.id]);
  if (existing.rows[0]) return existing.rows[0].id;
  const { rows } = await pool.query(
    `INSERT INTO cafes (user_id, name) VALUES ($1, 'Usaha Saya')
     ON CONFLICT (user_id) DO UPDATE SET user_id = excluded.user_id RETURNING id`,
    [user.id],
  );
  return rows[0].id;
}
