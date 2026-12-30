"use client";

import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  plugins: [emailOTPClient()],
});

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  PASSWORD_TOO_SHORT: "Password minimal 8 karakter.",
  PASSWORD_TOO_LONG: "Password maksimal 128 karakter.",
  INVALID_OTP: "Kode salah atau sudah kedaluwarsa.",
  TOO_MANY_ATTEMPTS: "Terlalu banyak percobaan. Minta kode baru.",
  EMAIL_NOT_VERIFIED: "Email belum terverifikasi. Cek kode di email Anda.",
  TOO_MANY_CODES:
    "Kode baru saja dikirim. Cek email kamu, atau coba lagi nanti.",
  INVALID_EMAIL_OR_PASSWORD: "Email atau password salah.",
  account_not_linked:
    "Email ini sudah terdaftar. Masukkan password-nya untuk menghubungkan Google.",
  email_not_verified:
    "Email Google ini belum terverifikasi. Daftar dengan email dan password.",
};

export function mapAuthError(code?: string, fallback?: string): string {
  if (code && code in AUTH_ERROR_MESSAGES) {
    return AUTH_ERROR_MESSAGES[code];
  }
  return fallback ?? "Terjadi kesalahan. Silakan coba lagi.";
}

export async function verifyEmailWithPassword(
  email: string,
  otp: string,
  password: string
) {
  return authClient.$fetch<{ status?: boolean; user?: { id: string; email: string; name: string } }>(
    "/email-otp/verify-email",
    {
      method: "POST",
      body: { email, otp, password },
    }
  );
}
