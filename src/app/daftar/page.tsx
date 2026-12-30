"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { authClient, mapAuthError } from "@/lib/auth-client";
import {
  AuthSplitLayout,
  GoogleMark,
} from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";

const PENDING_SIGNUP_STORAGE_KEY = "restoka_pending_signup";

export default function DaftarPage() {
  const router = useRouter();

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordTouched, setPasswordTouched] = React.useState(false);
  const [formSubmitted, setFormSubmitted] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);

  const isPasswordShort = password.length < 8;
  const showPasswordError =
    (passwordTouched && password.length > 0 && isPasswordShort) ||
    (formSubmitted && isPasswordShort);

  const nameError =
    formSubmitted && name.trim().length === 0 ? "Nama wajib diisi." : null;
  const emailError =
    formSubmitted && (!email.trim() || !email.includes("@"))
      ? "Masukkan alamat email yang valid."
      : null;

  const handleRegisterSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormSubmitted(true);
    setPasswordTouched(true);
    setServerError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (
      !trimmedName ||
      !trimmedEmail ||
      !trimmedEmail.includes("@") ||
      isPasswordShort
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await authClient.signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      if (error) {
        setServerError(mapAuthError(error.code, error.message));
        return;
      }

      try {
        window.sessionStorage.setItem(
          PENDING_SIGNUP_STORAGE_KEY,
          JSON.stringify({ email: trimmedEmail, password })
        );
      } catch {
        // Ignore sessionStorage unavailability; /otp will ask for password inline.
      }

      toast.success("Cek email kamu");
      router.push(`/otp?email=${encodeURIComponent(trimmedEmail)}`);
    } catch {
      setServerError("Terjadi kesalahan. Silakan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setServerError(null);
    setIsGoogleLoading(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/masuk",
      });
      if (error) {
        setServerError(mapAuthError(error.code, error.message));
        setIsGoogleLoading(false);
      }
    } catch {
      setServerError("Gagal menghubungkan Google. Silakan coba lagi.");
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      illustration="signup"
      backHref="/onboarding"
      backLabel="Kembali ke halaman awal"
    >
      <div>
        <div className="flex flex-col items-center text-center">
          <RestokaLogo showWordmark={false} size="lg" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#102A2C]">
            Buat akun Restoka
          </h1>
          <p className="mt-1.5 text-sm text-[#526465]">
            Pantau stok usaha Anda setiap hari.
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-[#FDECE7] border border-[#F4C9BC] px-4 py-3 text-xs font-medium text-[#A63817] flex items-start gap-2.5"
          >
            <AlertCircle
              className="size-4 shrink-0 mt-0.5 text-[#C9461F]"
              strokeWidth={1.75}
            />
            <span>{serverError}</span>
          </div>
        )}

        <form
          onSubmit={handleRegisterSubmit}
          noValidate
          className="mt-7 space-y-3.5"
        >
          {/* Nama */}
          <div>
            <label
              htmlFor="daftar-nama"
              className="block text-xs font-medium text-[#102A2C] mb-1.5"
            >
              Nama
            </label>
            <input
              id="daftar-nama"
              type="text"
              autoComplete="name"
              value={name}
              disabled={isSubmitting}
              onChange={(e) => {
                setName(e.target.value);
                if (serverError) setServerError(null);
              }}
              placeholder="Budi"
              aria-invalid={Boolean(nameError)}
              className={cn(
                "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                nameError ? "border-[#C9461F]" : "border-[#DCE4E3]"
              )}
            />
            {nameError && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#C9461F]">
                <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
                <span>{nameError}</span>
              </p>
            )}
          </div>

          {/* Email */}
          <div>
            <label
              htmlFor="daftar-email"
              className="block text-xs font-medium text-[#102A2C] mb-1.5"
            >
              Email
            </label>
            <input
              id="daftar-email"
              type="email"
              autoComplete="email"
              value={email}
              disabled={isSubmitting}
              onChange={(e) => {
                setEmail(e.target.value);
                if (serverError) setServerError(null);
              }}
              placeholder="nama@usaha.id"
              aria-invalid={Boolean(emailError)}
              className={cn(
                "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                emailError ? "border-[#C9461F]" : "border-[#DCE4E3]"
              )}
            />
            {emailError && (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#C9461F]">
                <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
                <span>{emailError}</span>
              </p>
            )}
          </div>

          {/* Password (01c validation) */}
          <div>
            <label
              htmlFor="daftar-password"
              className="block text-xs font-medium text-[#102A2C] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="daftar-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                disabled={isSubmitting}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (!passwordTouched) setPasswordTouched(true);
                  if (serverError) setServerError(null);
                }}
                onBlur={() => setPasswordTouched(true)}
                placeholder="Buat password"
                aria-invalid={showPasswordError}
                aria-describedby="daftar-password-hint"
                className={cn(
                  "h-11 w-full rounded-xl border bg-white pl-3.5 pr-11 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                  showPasswordError ? "border-[#C9461F]" : "border-[#DCE4E3]"
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Sembunyikan password" : "Tampilkan password"
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center size-8 rounded-lg text-[#526465] hover:text-[#102A2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F]"
              >
                {showPassword ? (
                  <EyeOff className="size-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="size-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
            {showPasswordError ? (
              <p
                id="daftar-password-hint"
                role="alert"
                className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#C9461F]"
              >
                <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
                <span>Password minimal 8 karakter.</span>
              </p>
            ) : (
              <p
                id="daftar-password-hint"
                className="mt-1.5 text-xs text-[#526465]"
              >
                Minimal 8 karakter
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || isGoogleLoading}
            className="mt-2 w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] disabled:bg-[#DCE4E3] disabled:text-[#8A9798] disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
          >
            {isSubmitting ? "Mendaftar..." : "Daftar"}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DCE4E3]" />
          <span className="text-xs text-[#526465]">atau</span>
          <div className="h-px flex-1 bg-[#DCE4E3]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignUp}
          disabled={isSubmitting || isGoogleLoading}
          className="w-full inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-full bg-white border border-[#DCE4E3] hover:bg-[#F7FAFA] disabled:opacity-60 disabled:cursor-not-allowed text-[#102A2C] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
        >
          <GoogleMark />
          <span>
            {isGoogleLoading ? "Menghubungkan..." : "Daftar dengan Google"}
          </span>
        </button>

        <p className="mt-7 text-center text-sm text-[#526465]">
          Sudah punya akun?{" "}
          <Link
            href="/masuk"
            className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
          >
            Masuk
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
