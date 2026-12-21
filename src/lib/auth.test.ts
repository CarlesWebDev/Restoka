import { afterAll, describe, expect, test } from "bun:test";

// Needs a database with the better-auth tables and db/schema.sql.
// Uses TEST_DATABASE_URL only, so it can never touch the app's own database.
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("guest account linking", async () => {
  if (!url) return;
  process.env.DATABASE_URL = url;
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET = "test-only-secret-test-only-secret";

  const { betterAuth } = await import("better-auth");
  const { auth } = await import("./auth");
  const { pool } = await import("./db");

  // The app's real options, plus email sign-in. It fires the same linking hook
  // as Google but needs no browser.
  const testAuth = betterAuth({
    ...auth.options,
    emailAndPassword: { enabled: true },
  });

  const emails: string[] = [];
  afterAll(async () => {
    await pool.query(`DELETE FROM "user" WHERE email = ANY($1)`, [emails]);
  });

  async function call(path: string, body: object, cookie = "") {
    const response = await testAuth.handler(
      new Request(`http://localhost:3000/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie,
        },
        body: JSON.stringify(body),
      }),
    );
    expect(response.status).toBe(200);
    const { user } = await response.json();
    emails.push(user.email);
    const cookies = response.headers.getSetCookie().map((c) => c.split(";")[0]);
    return { id: user.id as string, cookie: cookies.join("; ") };
  }

  const newAccount = () => ({
    name: "Pemilik Uji",
    email: `${crypto.randomUUID()}@example.test`,
    password: "test-password-123",
  });

  async function addCafe(userId: string, name: string) {
    await pool.query("INSERT INTO cafes (user_id, name) VALUES ($1, $2)", [userId, name]);
  }

  async function cafeNames(userId: string) {
    const { rows } = await pool.query("SELECT name FROM cafes WHERE user_id = $1", [userId]);
    return rows.map((row) => row.name);
  }

  test("the demo cafe moves to the new account and the guest is deleted", async () => {
    const guest = await call("/sign-in/anonymous", {});
    await addCafe(guest.id, "Kafe Demo");

    const owner = await call("/sign-up/email", newAccount(), guest.cookie);

    expect(await cafeNames(owner.id)).toEqual(["Kafe Demo"]);
    const { rowCount } = await pool.query(`SELECT 1 FROM "user" WHERE id = $1`, [guest.id]);
    expect(rowCount).toBe(0);
  });

  test("a complete demo cafe survives the move, including its sent order", async () => {
    const { createDemoCafe } = await import("./cafes");
    const guest = await call("/sign-in/anonymous", {});
    const cafeId = await createDemoCafe(guest.id);

    const owner = await call("/sign-up/email", newAccount(), guest.cookie);

    const { rows } = await pool.query(
      `SELECT c.id, o.status, o.approved_by,
              (SELECT count(*)::int FROM ingredients WHERE cafe_id = c.id) AS ingredients
       FROM cafes c JOIN purchase_orders o ON o.cafe_id = c.id WHERE c.user_id = $1`,
      [owner.id],
    );
    // The guest who approved the order is gone, so approved_by is empty.
    expect(rows).toEqual([{ id: cafeId, status: "sent", approved_by: null, ingredients: 10 }]);
  });

  test("a user who already has a cafe keeps it", async () => {
    const account = newAccount();
    const owner = await call("/sign-up/email", account);
    await addCafe(owner.id, "Kafe Asli");
    const guest = await call("/sign-in/anonymous", {});
    await addCafe(guest.id, "Kafe Demo");

    await call("/sign-in/email", account, guest.cookie);

    expect(await cafeNames(owner.id)).toEqual(["Kafe Asli"]);
  });
});
