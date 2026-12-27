// Import this file before any app module in a database test: it points the pool
// at TEST_DATABASE_URL, so a test can never touch the app's own database.
import { spyOn } from "bun:test";

export const testDatabaseUrl = process.env.TEST_DATABASE_URL;

process.env.DATABASE_URL = testDatabaseUrl ?? "";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = "test-only-secret-test-only-secret";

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
  // Two days old, so tests get the normal AI limit and not the one for new accounts.
  await pool.query(
    `UPDATE "user" SET "emailVerified" = true, "createdAt" = now() - interval '2 days' WHERE email = $1`,
    [email],
  );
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

type ModelReply = { tool: string; args: object } | { text: string } | { failure: string };

// Replaces fetch with a model that gives these replies in order, so no request
// leaves the machine. A reply may be a function, for ids known only during the run.
// `results()` returns what each tool sent back to the model.
export function mockModel(replies: (ModelReply | ((results: unknown[]) => ModelReply))[]) {
  const savedKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "test-key";
  let messages: { role: string; content: string }[] = [];
  const results = () => messages.filter((m) => m.role === "tool").map((m) => JSON.parse(m.content));
  let next = 0;
  const spy = spyOn(globalThis, "fetch").mockImplementation((async (_url: string, init: RequestInit) => {
    messages = JSON.parse(String(init.body)).messages;
    const entry = replies[next++];
    if (!entry) throw new Error("The model was called more often than the test expects");
    const reply = typeof entry === "function" ? entry(results()) : entry;
    if ("failure" in reply) return new Response(reply.failure, { status: 502 });
    const message =
      "text" in reply
        ? { content: reply.text }
        : {
            content: null,
            tool_calls: [
              { id: `call-${next}`, type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } },
            ],
          };
    return Response.json({ choices: [{ message }] });
  }) as unknown as typeof fetch);
  return {
    results,
    restore() {
      spy.mockRestore();
      if (savedKey === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = savedKey;
    },
  };
}
