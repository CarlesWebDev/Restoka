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
