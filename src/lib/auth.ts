import { betterAuth } from "better-auth";
import { emailOTP } from "better-auth/plugins";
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
  ],
});
