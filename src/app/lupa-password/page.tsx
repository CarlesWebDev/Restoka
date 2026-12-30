"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { cn } from "cn";
import { authClient, mapAuthError } from "@/lib/auth-client";
import { AuthSplitLayout } from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";

const OTP_LENGTH = 6;

export default function LupaPasswordPage() {
  // Step 1 (02e): request reset email
  // Step 2 (02f-02g): 6-box segmented OTP + new password
  // Step 3 (02h): mint success banner + CTA Masuk sekarang
  const [step, setStep] = React.useState<1 | 2 | 3>(1);

  const [email, setEmail] = React.useState("");
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [isSendingCode, setIsSendingCode] = React.useState(false);

  const [otpDigits, setOtpDigits] = React.useState<string[]>(
    Array(OTP_LENGTH).fill("")
  );
  const [newPassword, setNewPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordTouched, setPasswordTouched] = React.useState(false);
  const [resetSubmitted, setResetSubmitted] = React.useState(false);
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [countdown, setCountdown] = React.useState(0);
  const [isResetting, setIsResetting] = React.useState(false);
  const [isResending, setIsResending] = React.useState(false);

  const otpInputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const isPasswordShort = newPassword.length < 8;
  const showPasswordError =
    (passwordTouched && newPassword.length > 0 && isPasswordShort) ||
    (resetSubmitted && isPasswordShort);

  const handleRequestReset = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setEmailError("Masukkan alamat email yang valid.");
      return;
    }

    setEmailError(null);
    setIsSendingCode(true);
    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({
        email: trimmedEmail,
      });

      if (error) {
        setEmailError(mapAuthError(error.code, error.message));
        return;
      }

      setStep(2);
      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setNewPassword("");
      setPasswordTouched(false);
      setResetSubmitted(false);
      setOtpError(null);
      setCountdown(60);
      window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 50);
    } catch {
      setEmailError("Gagal mengirim kode reset. Silakan coba lagi.");
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (otpError) setOtpError(null);

    if (digit && index < OTP_LENGTH - 1) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array(OTP_LENGTH).fill("");
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    if (otpError) setOtpError(null);
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleResetSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setResetSubmitted(true);
    setPasswordTouched(true);

    const code = otpDigits.join("");
    if (code.length < OTP_LENGTH) {
      setOtpError("Masukkan 6 digit kode reset.");
      return;
    }

    if (isPasswordShort) {
      return;
    }

    setOtpError(null);
    setIsResetting(true);
    try {
      const { error } = await authClient.emailOtp.resetPassword({
        email: email.trim(),
        otp: code,
        password: newPassword,
      });

      if (error) {
        setOtpError(mapAuthError(error.code, error.message));
        return;
      }

      setStep(3);
    } catch {
      setOtpError("Gagal menyimpan password baru. Silakan coba lagi.");
    } finally {
      setIsResetting(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || isResending) return;

    setIsResending(true);
    setOtpError(null);
    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({
        email: email.trim(),
      });

      if (error) {
        setOtpError(mapAuthError(error.code, error.message));
        if (error.code === "TOO_MANY_CODES") {
          setCountdown(60);
        }
        return;
      }

      setOtpDigits(Array(OTP_LENGTH).fill(""));
      setCountdown(60);
      window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 50);
    } catch {
      setOtpError("Gagal mengirim ulang kode. Silakan coba lagi.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthSplitLayout
      illustration="otp"
      backHref={step === 2 ? undefined : "/masuk"}
      onBack={step === 2 ? () => setStep(1) : undefined}
      backLabel={
        step === 2 ? "Kembali ke input email" : "Kembali ke halaman masuk"
      }
    >
      {step === 1 && (
        <div>
          <div className="flex flex-col items-center text-center">
            <RestokaLogo showWordmark={false} size="lg" variant="question" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#102A2C]">
              Lupa password
            </h1>
            <p className="mt-2 text-sm text-[#526465] leading-relaxed">
              Kami akan mengirim kode ke email Anda.
            </p>
          </div>

          <form
            onSubmit={handleRequestReset}
            noValidate
            className="mt-7 space-y-4"
          >
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-medium text-[#102A2C] mb-1.5"
              >
                Email
              </label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                disabled={isSendingCode}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                placeholder="nama@usaha.id"
                aria-invalid={Boolean(emailError)}
                className={cn(
                  "h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-[#102A2C] placeholder:text-[#8A9798] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                  emailError ? "border-[#C9461F]" : "border-[#DCE4E3]"
                )}
              />
              {emailError && (
                <p
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs text-[#C9461F]"
                >
                  <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{emailError}</span>
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSendingCode}
              className="w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] disabled:bg-[#DCE4E3] disabled:text-[#8A9798] disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              {isSendingCode ? "Mengirim kode..." : "Kirim kode"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm">
            <Link
              href="/masuk"
              className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
            >
              Kembali ke Masuk
            </Link>
          </p>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="flex flex-col items-center text-center">
            <RestokaLogo showWordmark={false} size="lg" variant="question" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#102A2C]">
              Buat password baru
            </h1>
            <p className="mt-2 text-sm text-[#526465] leading-relaxed">
              Kalau email terdaftar, kodenya sudah kami kirim.
            </p>
          </div>

          {otpError && (
            <div
              role="alert"
              className="mt-5 rounded-xl bg-[#FDECE7] border border-[#F4C9BC] px-4 py-3 text-xs font-medium text-[#A63817] flex items-start gap-2.5"
            >
              <AlertCircle
                className="size-4 shrink-0 mt-0.5 text-[#C9461F]"
                strokeWidth={1.75}
              />
              <span>{otpError}</span>
            </div>
          )}

          <form
            onSubmit={handleResetSubmit}
            noValidate
            className="mt-6 space-y-5"
          >
            <fieldset disabled={isResetting}>
              <legend className="sr-only">Kode verifikasi 6 digit</legend>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      otpInputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    onPaste={handleOtpPaste}
                    aria-label={`Digit kode reset ke-${index + 1}`}
                    aria-invalid={Boolean(otpError)}
                    className={cn(
                      "aspect-square w-full rounded-xl border bg-white text-center text-lg font-semibold tabular-nums text-[#102A2C] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:opacity-60",
                      otpError ? "border-[#C9461F]" : "border-[#DCE4E3]"
                    )}
                  />
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="reset-password"
                className="block text-xs font-medium text-[#102A2C] mb-1.5"
              >
                Password baru
              </label>
              <div className="relative">
                <input
                  id="reset-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  disabled={isResetting}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (!passwordTouched) setPasswordTouched(true);
                  }}
                  onBlur={() => setPasswordTouched(true)}
                  placeholder="Buat password"
                  aria-invalid={showPasswordError}
                  aria-describedby="reset-password-hint"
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
                  id="reset-password-hint"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#C9461F]"
                >
                  <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Password minimal 8 karakter.</span>
                </p>
              ) : (
                <p
                  id="reset-password-hint"
                  className="mt-1.5 text-xs text-[#526465]"
                >
                  Minimal 8 karakter
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isResetting}
              className="w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] disabled:bg-[#DCE4E3] disabled:text-[#8A9798] disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              {isResetting ? "Menyimpan..." : "Simpan password"}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-[#526465]">
            Tidak menerima kode?{" "}
            <button
              type="button"
              onClick={handleResend}
              disabled={countdown > 0 || isResending}
              className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] disabled:text-[#8A9798] disabled:cursor-not-allowed tabular-nums underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
            >
              {countdown > 0
                ? `Kirim ulang kode (${countdown} dtk)`
                : isResending
                  ? "Mengirim..."
                  : "Kirim ulang kode"}
            </button>
          </p>
        </div>
      )}

      {step === 3 && (
        <div className="flex flex-col items-center text-center">
          <RestokaLogo showWordmark={false} size="lg" />

          <div
            role="status"
            className="mt-6 w-full rounded-2xl bg-[#DCEAE8] border border-[#0F6B6F]/20 px-4 py-4 text-left text-sm font-medium text-[#0F6B6F] flex items-start gap-3"
          >
            <CheckCircle2
              className="size-5 shrink-0 mt-0.5 text-[#0F6B6F]"
              strokeWidth={1.75}
            />
            <span>
              Password sudah diganti. Masuk dengan password baru Anda.
            </span>
          </div>

          <Link
            href="/masuk"
            className="mt-6 w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
          >
            Masuk sekarang
          </Link>
        </div>
      )}
    </AuthSplitLayout>
  );
}
