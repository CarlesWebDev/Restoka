// Import this file before any app module in a database test: it points the pool
// at TEST_DATABASE_URL, so a test can never touch the app's own database.
export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

process.env.DATABASE_URL = testDatabaseUrl ?? "";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = "test-only-secret-test-only-secret";

// Signs in as a guest through the real auth handler. Call cleanup when done:
// deleting the user also deletes the cafe and all its data.
export async function createGuest() {
  const { auth } = await import("./auth");
  const { pool } = await import("./db");

  const response = await auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/anonymous", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: "{}",
    }),
  );
  if (!response.ok) throw new Error(`Guest sign-in failed with status ${response.status}`);

  const { user } = await response.json();
  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const userId = user.id as string;
  return {
    userId,
    headers: new Headers({ cookie, "content-type": "application/json" }),
    cleanup: async () => {
      await pool.query(`DELETE FROM "user" WHERE id = $1`, [userId]);
    },
  };
}

// A verified email user, signed up and signed in through the real auth handler.
// Call cleanup when done: deleting the user also deletes the cafe and its data.
export async function createTestUser() {
  const { auth } = await import("./auth");
  const { pool } = await import("./db");
  const email = `test-${crypto.randomUUID()}@restoka.test`;
  const password = "test-password-123";
  const post = (path: string, body: object) =>
    auth.handler(
      new Request(`http://localhost:3000/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify(body),
      }),
    );

  const signUp = await post("/sign-up/email", { name: "Pemilik Uji", email, password });
  if (!signUp.ok) throw new Error(`Sign-up failed with status ${signUp.status}`);
  await pool.query(`UPDATE "user" SET "emailVerified" = true WHERE email = $1`, [email]);
  const signIn = await post("/sign-in/email", { email, password });
  if (!signIn.ok) throw new Error(`Sign-in failed with status ${signIn.status}`);

  const { user } = await signIn.json();
  const cookie = signIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const userId = user.id as string;
  return {
    userId,
    email,
    password,
    headers: new Headers({ cookie, "content-type": "application/json" }),
    cleanup: async () => {
      await pool.query(`DELETE FROM "user" WHERE id = $1`, [userId]);
      // Codes are keyed by email, not by user, so they are not deleted with the user.
      await pool.query("DELETE FROM verification WHERE identifier LIKE $1", [`%${email}%`]);
    },
  };
}
