"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AuthSplitLayout,
  GoogleMark,
} from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";

export default function DaftarPage() {
  const router = useRouter();

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordTouched, setPasswordTouched] = React.useState(false);
  const [formSubmitted, setFormSubmitted] = React.useState(false);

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

  const handleRegisterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormSubmitted(true);
    setPasswordTouched(true);

    if (
      !name.trim() ||
      !email.trim() ||
      !email.includes("@") ||
      isPasswordShort
    ) {
      return;
    }

    router.push(`/otp?email=${encodeURIComponent(email.trim())}`);
  };

  const handleGoogleSignUp = () => {
    toast.success("Akun Google terhubung untuk demo Restoka");
    router.push("/stok");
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
              onChange={(e) => setName(e.target.value)}
              placeholder="Budi"
              aria-invalid={Boolean(nameError)}
              className={cn(
                "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15",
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
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@usaha.id"
              aria-invalid={Boolean(emailError)}
              className={cn(
                "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15",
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
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (!passwordTouched) setPasswordTouched(true);
                }}
                onBlur={() => setPasswordTouched(true)}
                placeholder="Buat password"
                aria-invalid={showPasswordError}
                aria-describedby="daftar-password-hint"
                className={cn(
                  "h-11 w-full rounded-xl border bg-white pl-3.5 pr-11 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15",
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
            className="mt-2 w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
          >
            Daftar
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
          className="w-full inline-flex items-center justify-center gap-2.5 h-11 px-5 rounded-full bg-white border border-[#DCE4E3] hover:bg-[#F7FAFA] text-[#102A2C] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
        >
          <GoogleMark />
          <span>Daftar dengan Google</span>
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
