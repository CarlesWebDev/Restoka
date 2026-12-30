"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { authClient, mapAuthError } from "@/lib/auth-client";
import {
  AuthSplitLayout,
  GoogleMark,
} from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";
import { AuthPageSkeleton } from "@/components/restoka/page-skeletons";

const PENDING_SIGNUP_STORAGE_KEY = "restoka_pending_signup";

function MasukForm({
  errorParam,
  initialEmail,
}: {
  errorParam: string | null;
  initialEmail: string;
}) {
  const router = useRouter();

  const isAccountNotLinked = errorParam === "account_not_linked";
  const isEmailNotVerified = errorParam === "email_not_verified";

  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError("Email atau password salah.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await authClient.signIn.email({
        email: trimmedEmail,
        password,
        rememberMe,
      });

      if (error) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          try {
            window.sessionStorage.setItem(
              PENDING_SIGNUP_STORAGE_KEY,
              JSON.stringify({ email: trimmedEmail, password })
            );
          } catch {
            // Ignore storage unavailability
          }

          try {
            await authClient.emailOtp.sendVerificationOtp({
              email: trimmedEmail,
              type: "email-verification",
            });
          } catch {
            // Ignore 429 or transient send error per docs/api.md
          }

          router.push(`/otp?email=${encodeURIComponent(trimmedEmail)}`);
          return;
        }

        setAuthError(mapAuthError(error.code, error.message));
        return;
      }

      if (isAccountNotLinked) {
        const linkRes = await authClient.linkSocial({
          provider: "google",
          callbackURL: "/dashboard",
        });

        if (linkRes?.error) {
          setAuthError(mapAuthError(linkRes.error.code, linkRes.error.message));
          return;
        }

        return;
      }

      toast.success("Berhasil masuk ke Restoka");
      router.replace("/dashboard");
    } catch {
      setAuthError("Terjadi kesalahan. Silakan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsGoogleLoading(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/masuk",
      });
      if (error) {
        setAuthError(mapAuthError(error.code, error.message));
        setIsGoogleLoading(false);
      }
    } catch {
      setAuthError("Gagal masuk dengan Google. Silakan coba lagi.");
      setIsGoogleLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      illustration="signin"
      backHref="/onboarding"
      backLabel="Kembali ke halaman awal"
      redirectIfAuthenticated={!isAccountNotLinked}
    >
      <div>
        <div className="flex flex-col items-center text-center">
          <RestokaLogo showWordmark={false} size="lg" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#102A2C]">
            {isAccountNotLinked ? "Hubungkan Google" : "Masuk ke Restoka"}
          </h1>
          <p className="mt-1.5 text-sm text-[#526465] leading-relaxed">
            {isAccountNotLinked
              ? "Email ini sudah terdaftar. Masukkan password-nya untuk menghubungkan Google."
              : "Lanjutkan memantau stok usaha Anda."}
          </p>
        </div>

        {/* 02d Email not verified banner */}
        {isEmailNotVerified && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-[#FDECE7] border border-[#F4C9BC] px-4 py-3.5 text-xs text-[#A63817] space-y-2.5"
          >
            <div className="flex items-start gap-2.5 font-medium">
              <AlertCircle
                className="size-4 shrink-0 mt-0.5 text-[#C9461F]"
                strokeWidth={1.75}
              />
              <span>
                Email Google ini belum terverifikasi. Daftar dengan email dan
                password.
              </span>
            </div>
            <div>
              <Link
                href="/daftar"
                className="inline-flex items-center justify-center h-8 px-4 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] text-white text-xs font-medium transition-colors"
              >
                Daftar dengan email
              </Link>
            </div>
          </div>
        )}

        {/* 02b Invalid credentials banner */}
        {authError && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-[#FDECE7] border border-[#F4C9BC] px-4 py-3 text-xs font-medium text-[#A63817] flex items-start gap-2.5"
          >
            <AlertCircle
              className="size-4 shrink-0 mt-0.5 text-[#C9461F]"
              strokeWidth={1.75}
            />
            <span>{authError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-3.5">
          <div>
            <label
              htmlFor="masuk-email"
              className="block text-xs font-medium text-[#102A2C] mb-1.5"
            >
              Email
            </label>
            <input
              id="masuk-email"
              type="email"
              autoComplete="email"
              value={email}
              disabled={isSubmitting}
              onChange={(e) => {
                setEmail(e.target.value);
                if (authError) setAuthError(null);
              }}
              placeholder="nama@usaha.id"
              aria-invalid={Boolean(authError)}
              className={cn(
                "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                authError ? "border-[#C9461F]" : "border-[#DCE4E3]"
              )}
            />
          </div>

          <div>
            <label
              htmlFor="masuk-password"
              className="block text-xs font-medium text-[#102A2C] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="masuk-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                disabled={isSubmitting}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="Masukkan password"
                aria-invalid={Boolean(authError)}
                className={cn(
                  "h-11 w-full rounded-xl border bg-white pl-3.5 pr-11 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                  authError ? "border-[#C9461F]" : "border-[#DCE4E3]"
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
          </div>

          {/* Row: Ingat saya checkbox on left, Lupa password? link on right */}
          {!isAccountNotLinked && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-[#334849] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="size-4 rounded border-[#DCE4E3] accent-[#0F6B6F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F]"
                />
                <span>Ingat saya</span>
              </label>
              <Link
                href="/lupa-password"
                className="text-xs font-medium text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
              >
                Lupa password?
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isGoogleLoading}
            className="mt-2 w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] disabled:bg-[#DCE4E3] disabled:text-[#8A9798] disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
          >
            {isSubmitting
              ? isAccountNotLinked
                ? "Menghubungkan..."
                : "Masuk..."
              : isAccountNotLinked
                ? "Masuk & hubungkan"
                : "Masuk"}
          </button>
        </form>

        {!isAccountNotLinked && (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#DCE4E3]" />
              <span className="text-xs text-[#526465]">atau</span>
              <div className="h-px flex-1 bg-[#DCE4E3]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting || isGoogleLoading}
              className="w-full inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-full bg-white border border-[#DCE4E3] hover:bg-[#F7FAFA] disabled:opacity-60 disabled:cursor-not-allowed text-[#102A2C] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              <GoogleMark />
              <span>
                {isGoogleLoading ? "Menghubungkan..." : "Masuk dengan Google"}
              </span>
            </button>
          </>
        )}

        {isAccountNotLinked ? (
          <p className="mt-7 text-center text-sm">
            <Link
              href="/lupa-password"
              className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
            >
              Lupa password?
            </Link>
          </p>
        ) : (
          <p className="mt-7 text-center text-sm text-[#526465]">
            Belum punya akun?{" "}
            <Link
              href="/daftar"
              className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
            >
              Daftar
            </Link>
          </p>
        )}
      </div>
    </AuthSplitLayout>
  );
}

function MasukContent() {
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const initialEmail = searchParams.get("email")?.trim() ?? "";
  return (
    <MasukForm
      key={`${errorParam ?? "default"}-${initialEmail}`}
      errorParam={errorParam}
      initialEmail={initialEmail}
    />
  );
}

export default function MasukPage() {
  return (
    <React.Suspense fallback={<AuthPageSkeleton />}>
      <MasukContent />
    </React.Suspense>
  );
}
