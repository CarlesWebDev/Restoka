import { betterAuth } from "better-auth";
import { anonymous } from "better-auth/plugins";
import { pool } from "./db";

export const auth = betterAuth({
  database: pool,
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      prompt: "select_account",
    },
  },
  plugins: [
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
