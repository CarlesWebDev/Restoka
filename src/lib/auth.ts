import { betterAuth } from "better-auth";
import { anonymous, emailOTP } from "better-auth/plugins";
import { pool } from "./db";
import { sendMail } from "./mail";

const codeSubjects: Record<string, string> = {
  "email-verification": "Kode verifikasi Restoka",
  "forget-password": "Kode reset password Restoka",
};

export const auth = betterAuth({
  database: pool,
  // Sign-in waits until the email is verified with a code (emailOTP below).
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  // A Google sign-in for an email already registered with a password is refused
  // with account_not_linked. The UI then asks for that password and calls
  // linkSocial, so nobody can take an account by registering its email first.
  account: { accountLinking: { disableImplicitLinking: true } },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      prompt: "select_account",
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
        if (!subject) return; // Sign-in by code is not offered.
        await sendMail({
          to: email,
          subject,
          text: `Kode kamu: ${otp}. Berlaku 5 menit. Abaikan email ini kalau kamu tidak memintanya.`,
        });
      },
    }),
    // "Coba Demo": a guest gets a real user row and session without signing up.
    anonymous({
      // Runs when a guest signs in with Google. Better-auth deletes the guest
      // right after, which would delete the demo cafe too, so move it first.
      // A user who already has a cafe keeps that one.
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        await pool.query(
          `UPDATE cafes SET user_id = $1
           WHERE user_id = $2
             AND NOT EXISTS (SELECT 1 FROM cafes WHERE user_id = $1)`,
          [newUser.user.id, anonymousUser.user.id],
        );
      },
    }),
  ],
});
