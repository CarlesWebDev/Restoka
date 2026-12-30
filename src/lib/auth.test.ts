import { createTestUser, testDatabaseUrl } from "./test-helpers";
import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { GET as ingredientsRoute } from "@/app/api/ingredients/route";
import { auth } from "./auth";
import * as codeLimit from "./code-limit";
import { pool } from "./db";
import { sentMails } from "./mail";

describe.skipIf(!testDatabaseUrl)("email and password accounts", () => {
  const emails: string[] = [];
  afterAll(async () => {
    await pool.query(`DELETE FROM "user" WHERE email = ANY($1)`, [emails]);
    // Codes are keyed by email, not by user, so they are not deleted with the user.
    await pool.query("DELETE FROM verification WHERE identifier LIKE '%@restoka.test%'");
  });

  async function call(path: string, body: object) {
    const response = await auth.handler(
      new Request(`http://localhost:3000/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify(body),
      }),
    );
    const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    return { status: response.status, json: await response.json().catch(() => null), cookie };
  }

  function newAccount(password = "test-password-123") {
    const email = `test-${crypto.randomUUID()}@restoka.test`;
    emails.push(email);
    return { name: "Pemilik Uji", email, password };
  }

  // The latest code mailed to this address.
  function lastCode(email: string) {
    const mail = sentMails.filter((m) => m.to === email).at(-1);
    return mail?.text.match(/\b\d{6}\b/)?.[0];
  }

  // Pretends the last code for this address was asked for more than a minute ago.
  const minuteLater = (email: string) =>
    pool.query(
      `UPDATE verification SET "createdAt" = "createdAt" - interval '61 seconds' WHERE identifier = $1`,
      [`mail-request:${email}`],
    );
  const askCode = (email: string) =>
    call("/email-otp/send-verification-otp", { email, type: "email-verification" });
  const mailsTo = (email: string) => sentMails.filter((m) => m.to === email).length;

  // What the code screen sends: the code and the password typed at sign-up.
  const verify = ({ email, password }: { email: string; password: string }, otp = lastCode(email)) =>
    call("/email-otp/verify-email", { email, otp, password });

  async function verifiedAccount() {
    const account = newAccount();
    await call("/sign-up/email", account);
    expect((await verify(account)).status).toBe(200);
    return account;
  }

  test("sign-up sends a code and sign-in waits for it", async () => {
    const account = newAccount();
    expect((await call("/sign-up/email", account)).status).toBe(200);

    const mail = sentMails.find((m) => m.to === account.email);
    expect(mail?.subject).toBe("Kode verifikasi Restoka");
    expect(mail?.text).toMatch(/^Kode kamu: \d{6}\. Berlaku 5 menit\./);

    const signIn = await call("/sign-in/email", account);
    expect(signIn.status).toBe(403);
    expect(signIn.cookie).not.toContain("session_token");
    const { rowCount } = await pool.query(
      `SELECT 1 FROM cafes c JOIN "user" u ON u.id = c.user_id WHERE u.email = $1`,
      [account.email],
    );
    expect(rowCount).toBe(0);
  });

  test("the code verifies the email, once", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    const otp = lastCode(account.email);

    expect((await verify(account, otp)).status).toBe(200);
    expect((await call("/sign-in/email", account)).status).toBe(200);
    expect((await verify(account, otp)).status).not.toBe(200);
  });

  test("the password sent with the code wins, whoever signed up first or last", async () => {
    for (const attackerFirst of [true, false]) {
      const victim = newAccount("victim-password-1");
      const attacker = { ...victim, password: "attacker-password-1" };
      for (const account of attackerFirst ? [attacker, victim] : [victim, attacker]) {
        expect((await call("/sign-up/email", account)).status).toBe(200);
        await minuteLater(victim.email);
      }
      expect((await askCode(victim.email)).status).toBe(200);

      expect((await verify(victim)).status).toBe(200);
      expect((await call("/sign-in/email", attacker)).status).toBe(401);
      expect((await call("/sign-in/email", victim)).status).toBe(200);
    }
  }, 20_000);

  test("a code without a valid password is refused and not used up", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    const otp = lastCode(account.email);
    for (const password of [undefined, "1234567", "x".repeat(129)]) {
      const refused = await call("/email-otp/verify-email", { email: account.email, otp, password });
      expect(refused.status).toBe(400);
      expect(refused.json.code).toBe(password && password.length > 8 ? "PASSWORD_TOO_LONG" : "PASSWORD_TOO_SHORT");
    }
    expect((await verify(account, otp)).status).toBe(200);
  }, 15_000);

  test("a verification code cannot change the password of a verified account", async () => {
    const account = await verifiedAccount();
    await minuteLater(account.email);
    expect((await askCode(account.email)).status).toBe(200);
    await verify({ ...account, password: "other-password-1" });
    expect((await call("/sign-in/email", account)).status).toBe(200);
  }, 15_000);

  test("one code per minute for each address, and the first one stays valid", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    // U+212A (Kelvin sign) becomes a plain k in lower case.
    for (const email of [account.email, account.email.toUpperCase(), account.email.replace("k", "\u212A")]) {
      const refused = await askCode(email);
      expect(refused.status).toBe(429);
      expect(refused.json.code).toBe("TOO_MANY_CODES");
    }
    // The other ways to get a code mailed share the limit.
    for (const path of ["/email-otp/request-password-reset", "/forget-password/email-otp", "/send-verification-email"]) {
      expect((await call(path, { email: account.email })).status).toBe(429);
    }
    expect(mailsTo(account.email)).toBe(1);
    expect((await verify(account)).status).toBe(200);
  }, 15_000);

  test("five codes per hour for each address", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    for (let i = 0; i < 4; i++) {
      await minuteLater(account.email);
      expect((await askCode(account.email)).status).toBe(200);
    }
    await minuteLater(account.email);
    expect((await askCode(account.email)).status).toBe(429);
    expect(mailsTo(account.email)).toBe(5);
  }, 20_000);

  test("an address without an account gets the same answers and no mail", async () => {
    const { email } = newAccount();
    expect((await call("/email-otp/request-password-reset", { email })).status).toBe(200);
    expect((await call("/email-otp/request-password-reset", { email })).status).toBe(429);
    expect(mailsTo(email)).toBe(0);
    // Only mail that was sent counts toward the daily total.
    const { rowCount } = await pool.query("SELECT 1 FROM verification WHERE identifier = $1", [`mail-sent:${email}`]);
    expect(rowCount).toBe(0);
  }, 15_000);

  test("the daily total stops every new code", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    const { email } = newAccount();
    // The mail above counts, so a total of 1 is used up.
    expect(await codeLimit.reserveCode(email, 1)).toBe(false);
    expect(await codeLimit.reserveCode(email, codeLimit.CODE_MAILS_PER_DAY)).toBe(true);
  }, 15_000);

  test("sign-ups leave part of the daily total to password resets", async () => {
    const reserve = spyOn(codeLimit, "reserveCode");
    try {
      const account = newAccount();
      await call("/sign-up/email", account);
      expect(reserve).toHaveBeenLastCalledWith(account.email, codeLimit.CODE_MAILS_PER_DAY - codeLimit.RESET_MAILS_KEPT);
      await call("/email-otp/request-password-reset", { email: account.email });
      expect(reserve).toHaveBeenLastCalledWith(account.email, codeLimit.CODE_MAILS_PER_DAY);
    } finally {
      reserve.mockRestore();
    }
  }, 15_000);

  test("an unverified account gets no reset code", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    await minuteLater(account.email);
    expect((await call("/email-otp/request-password-reset", { email: account.email })).status).toBe(200);
    expect(mailsTo(account.email)).toBe(1);
  }, 15_000);

  test("sign-in by code is off", async () => {
    const account = await verifiedAccount();
    const send = await call("/email-otp/send-verification-otp", { email: account.email, type: "sign-in" });
    expect(send.status).toBe(400);
    const { rowCount } = await pool.query("SELECT 1 FROM verification WHERE identifier LIKE $1", [
      `%sign-in%${account.email}%`,
    ]);
    expect(rowCount).toBe(0);
    expect((await call("/sign-in/email-otp", { email: account.email, otp: "000000" })).status).toBe(404);
  }, 15_000);

  test("three wrong codes block the code", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    const otp = lastCode(account.email)!;
    const wrong = otp === "000000" ? "111111" : "000000";

    for (let i = 0; i < 3; i++) {
      expect((await verify(account, wrong)).status).not.toBe(200);
    }
    expect((await verify(account, otp)).status).not.toBe(200);
  });

  test("the code is not stored as plain text", async () => {
    const account = newAccount();
    await call("/sign-up/email", account);
    const otp = lastCode(account.email)!;
    const { rows } = await pool.query("SELECT value FROM verification WHERE identifier LIKE $1", [
      `%${account.email}%`,
    ]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => !String(row.value).includes(otp))).toBe(true);
  });

  test("a forgotten password is reset with a code", async () => {
    const account = await verifiedAccount();
    const { cookie } = await call("/sign-in/email", account);
    const open = () =>
      ingredientsRoute(new Request("http://localhost:3000/api/ingredients", { headers: { cookie } }), undefined);
    expect((await open()).status).toBe(200);
    await minuteLater(account.email);
    expect((await call("/email-otp/request-password-reset", { email: account.email })).status).toBe(200);
    const mail = sentMails.filter((m) => m.to === account.email).at(-1);
    expect(mail?.subject).toBe("Kode reset password Restoka");

    const reset = await call("/email-otp/reset-password", {
      email: account.email,
      otp: lastCode(account.email),
      password: "new-password-456",
    });
    expect(reset.status).toBe(200);
    expect((await call("/sign-in/email", account)).status).not.toBe(200);
    expect((await call("/sign-in/email", { ...account, password: "new-password-456" })).status).toBe(200);
    // Someone who was already signed in is signed out.
    expect((await open()).status).toBe(401);
  }, 15_000);

  test("email capitals do not matter", async () => {
    const account = await verifiedAccount();
    const signIn = await call("/sign-in/email", { ...account, email: account.email.toUpperCase() });
    expect(signIn.status).toBe(200);
    const { rows } = await pool.query(`SELECT id FROM "user" WHERE email = $1`, [account.email]);
    expect(signIn.json.user.id).toBe(rows[0].id);
  });

  test("a short password is refused", async () => {
    const account = newAccount("1234567");
    expect((await call("/sign-up/email", account)).status).not.toBe(200);
    const { rowCount } = await pool.query(`SELECT 1 FROM "user" WHERE email = $1`, [account.email]);
    expect(rowCount).toBe(0);
    // The owner can correct it at once: a refused sign-up does not start the wait.
    expect((await call("/sign-up/email", { ...account, password: "test-password-123" })).status).toBe(200);
  });

  test("a new account gets an empty cafe", async () => {
    const user = await createTestUser();
    try {
      const response = await ingredientsRoute(
        new Request("http://localhost:3000/api/ingredients", { headers: user.headers }),
        undefined,
      );
      expect(response.status).toBe(200);
      expect((await response.json()).ingredients).toEqual([]);
      const { rows } = await pool.query("SELECT name FROM cafes WHERE user_id = $1", [user.userId]);
      expect(rows).toEqual([{ name: "Usaha Saya" }]);
    } finally {
      await user.cleanup();
    }
  });

  test("Google does not link to an existing account by itself", () => {
    expect(auth.options.account?.accountLinking?.disableImplicitLinking).toBe(true);
  });

  test("a Google ID token is not a sign-in, and an unverified Google email gets no session", async () => {
    const signIn = await call("/sign-in/social", { provider: "google", idToken: { token: "any" } });
    expect(signIn.status).toBe(404);
    expect(signIn.json.code).toBe("ID_TOKEN_NOT_SUPPORTED");
    expect(auth.options.socialProviders.google.requireEmailVerification).toBe(true);
  });
});
