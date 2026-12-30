"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Bell } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { AuthSplitLayout } from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";
import { AuthPageSkeleton } from "@/components/restoka/page-skeletons";

const OTP_LENGTH = 6;
const MAX_WRONG_ATTEMPTS = 3;

function OtpFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get("email")?.trim() || "nama@usaha.id";

  const [otpDigits, setOtpDigits] = React.useState<string[]>(
    Array(OTP_LENGTH).fill("")
  );
  const [wrongAttempts, setWrongAttempts] = React.useState(0);
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [resendBanner, setResendBanner] = React.useState(false);
  const [countdown, setCountdown] = React.useState(0);

  const otpInputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const handleOtpChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (otpError && wrongAttempts < MAX_WRONG_ATTEMPTS) {
      setOtpError(null);
    }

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
    if (otpError && wrongAttempts < MAX_WRONG_ATTEMPTS) {
      setOtpError(null);
    }
    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtp = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (wrongAttempts >= MAX_WRONG_ATTEMPTS) {
      return;
    }

    const code = otpDigits.join("");
    if (code.length < OTP_LENGTH) {
      setOtpError("Masukkan 6 digit kode verifikasi.");
      return;
    }

    if (code === "000000") {
      const nextAttempts = wrongAttempts + 1;
      setWrongAttempts(nextAttempts);
      setResendBanner(false);
      if (nextAttempts >= MAX_WRONG_ATTEMPTS) {
        setOtpError("Terlalu banyak percobaan. Minta kode baru.");
      } else {
        setOtpError("Kode salah atau sudah kedaluwarsa.");
      }
      return;
    }

    toast.success("Email berhasil diverifikasi");
    router.push("/stok");
  };

  const handleResendCode = () => {
    if (countdown > 0) return;
    setWrongAttempts(0);
    setOtpError(null);
    setOtpDigits(Array(OTP_LENGTH).fill(""));
    setResendBanner(true);
    setCountdown(60);
    window.setTimeout(() => {
      otpInputRefs.current[0]?.focus();
    }, 50);
  };

  const isLocked = wrongAttempts >= MAX_WRONG_ATTEMPTS;

  return (
    <AuthSplitLayout
      illustration="otp"
      backHref="/daftar"
      backLabel="Kembali ke formulir daftar"
    >
      <div className="flex min-h-[calc(100vh-5rem)] flex-col justify-between">
        <div aria-hidden="true" />

        <div>
          <div className="flex flex-col items-center text-center">
            <RestokaLogo showWordmark={false} size="xl" variant="question" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#102A2C]">
              Masukkan kode
            </h1>
            <p className="mt-2 text-sm text-[#526465] leading-relaxed">
              Kami mengirim 6 angka ke {email}.
              <br />
              Kode berlaku 5 menit.
            </p>
          </div>

          {/* 01g Neutral gray resend banner with bell icon */}
          {resendBanner && (
            <div
              role="status"
              className="mt-5 rounded-xl bg-[#F1F5F5] border border-[#DCE4E3] px-4 py-3 text-xs text-[#334849] flex items-start gap-2.5"
            >
              <Bell
                className="size-4 shrink-0 mt-0.5 text-[#526465]"
                strokeWidth={1.75}
              />
              <span>
                Kode baru saja dikirim. Cek email Anda, atau coba lagi dalam{" "}
                <strong className="tabular-nums text-[#102A2C]">
                  {countdown} detik
                </strong>
                .
              </span>
            </div>
          )}

          {/* 01e / 01f Error alert */}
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

          <form onSubmit={handleVerifyOtp} className="mt-6">
            <fieldset disabled={isLocked}>
              <legend className="sr-only">Kode verifikasi 6 digit</legend>
              <div className="flex items-center justify-center gap-2">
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
                    aria-label={`Digit kode ke-${index + 1}`}
                    aria-invalid={Boolean(otpError)}
                    className={cn(
                      "h-12 w-12 rounded-xl border bg-white text-center text-lg font-semibold tabular-nums text-[#102A2C] outline-none transition-colors focus:border-[#0F6B6F] focus:ring-2 focus:ring-[#0F6B6F]/15 disabled:bg-[#F7FAFA] disabled:opacity-60 disabled:cursor-not-allowed",
                      otpError ? "border-[#C9461F]" : "border-[#DCE4E3]"
                    )}
                  />
                ))}
              </div>
            </fieldset>

            <button
              type="submit"
              disabled={isLocked}
              className="mt-6 w-full inline-flex items-center justify-center h-11 px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] disabled:bg-[#DCE4E3] disabled:text-[#8A9798] disabled:cursor-not-allowed text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              Verifikasi kode
            </button>
          </form>
        </div>

        <p className="pt-8 text-center text-sm text-[#526465]">
          Tidak menerima kode?{" "}
          <button
            type="button"
            onClick={handleResendCode}
            disabled={countdown > 0}
            className="font-semibold text-[#0F6B6F] hover:text-[#0C575A] disabled:text-[#8A9798] disabled:cursor-not-allowed tabular-nums underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
          >
            {countdown > 0
              ? `Kirim ulang kode (${countdown} dtk)`
              : "Kirim ulang kode"}
          </button>
        </p>
      </div>
    </AuthSplitLayout>
  );
}

export default function OtpPage() {
  return (
    <React.Suspense fallback={<AuthPageSkeleton />}>
      <OtpFormContent />
    </React.Suspense>
  );
}
