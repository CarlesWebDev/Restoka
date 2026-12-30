import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { z } from "zod";
import { CODE_MAILS_PER_DAY, countCodeMail, RESET_MAILS_KEPT, reserveCode } from "./code-limit";
import { pool } from "./db";
import { sendMail } from "./mail";

const codeSubjects: Record<string, string> = {
  "email-verification": "Kode verifikasi Restoka",
  "forget-password": "Kode reset password Restoka",
};

// Every endpoint that can mail a code, with the daily total at which it stops.
const codePaths = new Map([
  ["/sign-up/email", CODE_MAILS_PER_DAY - RESET_MAILS_KEPT],
  ["/send-verification-email", CODE_MAILS_PER_DAY - RESET_MAILS_KEPT],
  ["/email-otp/send-verification-otp", CODE_MAILS_PER_DAY - RESET_MAILS_KEPT],
  ["/email-otp/request-password-reset", CODE_MAILS_PER_DAY],
  ["/forget-password/email-otp", CODE_MAILS_PER_DAY],
]);

export const auth = betterAuth({
  database: pool,
  // Sign-in waits until the email is verified with a code (emailOTP below).
  // A password reset signs out every device, so an intruder does not stay in.
  emailAndPassword: { enabled: true, requireEmailVerification: true, revokeSessionsOnPasswordReset: true },
  // Anyone can sign up with someone else's email, so a password or session from
  // before the code proves nothing. Both go, and the hook below saves the password
  // sent with the code. If that fails, the owner still gets in with a reset.
  emailVerification: {
    beforeEmailVerification: async (user) => {
      if (user.emailVerified) return;
      await pool.query(`DELETE FROM session WHERE "userId" = $1`, [user.id]);
      await pool.query(`DELETE FROM account WHERE "userId" = $1`, [user.id]);
    },
  },
  // Sign-in by code is not offered.
  disabledPaths: ["/sign-in/email-otp"],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/email-otp/send-verification-otp" && ctx.body?.type === "sign-in") {
        throw new APIError("BAD_REQUEST", { code: "INVALID_OTP_TYPE", message: "Sign-in by code is off" });
      }
      if (ctx.path === "/email-otp/verify-email" || ctx.path === "/sign-up/email") {
        // Checked first, so a bad password does not use up the code or start the wait.
        const { minPasswordLength, maxPasswordLength } = ctx.context.password.config;
        const password: unknown = ctx.body?.password;
        if (typeof password !== "string" || password.length < minPasswordLength) {
          throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_SHORT", message: "Password too short" });
        }
        if (password.length > maxPasswordLength) {
          throw new APIError("BAD_REQUEST", { code: "PASSWORD_TOO_LONG", message: "Password too long" });
        }
      }
      const dailyTotal = codePaths.get(ctx.path);
      if (dailyTotal) {
        // Lower case first, as better-auth does: some characters only become valid then.
        const email = z.string().toLowerCase().pipe(z.email()).safeParse(ctx.body?.email);
        // better-auth refuses a bad address itself.
        if (email.success && !(await reserveCode(email.data, dailyTotal))) {
          throw new APIError("TOO_MANY_REQUESTS", { code: "TOO_MANY_CODES", message: "Too many codes, try again later" });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/email-otp/verify-email") return;
      const userId = (ctx.context.returned as { user?: { id: string } } | undefined)?.user?.id;
      if (!userId) return; // The code was refused.
      // An account that was verified before keeps its logins and its password.
      if ((await ctx.context.internalAdapter.findAccounts(userId)).length) return;
      await ctx.context.internalAdapter.createAccount({
        userId,
        providerId: "credential",
        accountId: userId,
        password: await ctx.context.password.hash(ctx.body.password),
      });
    }),
  },
  // A Google sign-in for an email already registered with a password is refused
  // with account_not_linked. The UI then asks for that password and calls
  // linkSocial, so nobody can take an account by registering its email first.
  account: { accountLinking: { disableImplicitLinking: true } },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      // No forced prompt: Google auto-signs in when 1 account is active and shows account picker when 2+.
      // The app only uses the redirect. An ID token would be a login that a password
      // reset cannot end.
      disableIdTokenSignIn: true,
      // No session until Google or a code has verified the email.
      requireEmailVerification: true,
    },
  },
  plugins: [
    // 6-digit codes, valid 5 minutes, 3 attempts (the plugin's defaults).
    emailOTP({
      sendVerificationOnSignUp: true,
      overrideDefaultEmailVerification: true,
      storeOTP: "hashed",
      sendVerificationOTP: async ({ email, otp, type }) => {
        const subject = codeSubjects[type];
        if (!subject) return;
        if (type === "forget-password") {
          // A reset would verify the email but keep logins from before that. Sign-up with
          // a code removes them, so an unverified account has to sign up again.
          const { rowCount } = await pool.query(`SELECT 1 FROM "user" WHERE email = $1 AND "emailVerified"`, [email]);
          if (!rowCount) return;
        }
        await countCodeMail(email);
        await sendMail({
          to: email,
          subject,
          text: `Kode kamu: ${otp}. Berlaku 5 menit. Abaikan email ini kalau kamu tidak memintanya.`,
        });
      },
    }),
  ],
});
