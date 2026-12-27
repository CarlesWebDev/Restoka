import { pool, withTransaction } from "./db";

// Codes are mailed to anyone who types an address, so these limits protect that
// mailbox and the Resend quota (100 mails a day on the free plan).
const CODES_PER_HOUR = 5;
export const CODE_MAILS_PER_DAY = 90;
// Only password resets may use these last mails of the day, so sign-ups cannot block them.
export const RESET_MAILS_KEPT = 20;

// The rows live in better-auth's verification table, which already holds short-lived
// rows keyed by email. Its own identifiers never start with "mail-".

// Call before a code is made, because a new code replaces the one already mailed.
// It counts requests, not mails, so the answer does not show whether an account exists.
// False means: wait a minute, or the hourly or daily limit is reached.
export async function reserveCode(email: string, dailyTotal: number): Promise<boolean> {
  const request = `mail-request:${email.toLowerCase()}`;
  return withTransaction(async (db) => {
    // One at a time, so two requests cannot both take the last slot.
    await db.query("SELECT pg_advisory_xact_lock(hashtext('code_limit'))");
    await db.query(`DELETE FROM verification WHERE identifier LIKE 'mail-%' AND "expiresAt" < now()`);
    const { rows } = await db.query(
      `SELECT count(*) FILTER (WHERE identifier = $1)::int AS hour,
              count(*) FILTER (WHERE identifier = $1 AND "createdAt" > now() - interval '60 seconds')::int AS minute,
              count(*) FILTER (WHERE identifier LIKE 'mail-sent:%')::int AS day
       FROM verification WHERE identifier = $1 OR identifier LIKE 'mail-sent:%'`,
      [request],
    );
    if (rows[0].minute > 0 || rows[0].hour >= CODES_PER_HOUR || rows[0].day >= dailyTotal) return false;
    await db.query(
      `INSERT INTO verification (id, identifier, value, "expiresAt")
       VALUES (gen_random_uuid()::text, $1, '', now() + interval '1 hour')`,
      [request],
    );
    return true;
  });
}

// Counts one mail toward the daily total.
export async function countCodeMail(email: string): Promise<void> {
  await pool.query(
    `INSERT INTO verification (id, identifier, value, "expiresAt")
     VALUES (gen_random_uuid()::text, $1, '', now() + interval '24 hours')`,
    [`mail-sent:${email.toLowerCase()}`],
  );
}
