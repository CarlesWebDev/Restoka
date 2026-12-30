"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "cn";
import { authClient } from "@/lib/auth-client";

export type AuthIllustrationVariant =
  | "onboarding"
  | "signup"
  | "signin"
  | "otp";

export interface AuthSplitLayoutProps {
  children: React.ReactNode;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  illustration?: AuthIllustrationVariant;
  redirectIfAuthenticated?: boolean;
  className?: string;
}

const ILLUSTRATION_MAP: Record<AuthIllustrationVariant, string> = {
  onboarding: "/images/onboarding.svg",
  signup: "/images/signup.svg",
  signin: "/images/signin.svg",
  otp: "/images/otp.svg",
};

const BENEFITS = [
  {
    headline: "Pantau stok dan bandingkan pemasok dalam satu layar.",
    sublabel: "Perkirakan stok",
  },
  {
    headline: "Pilih pemasok paling hemat tanpa bahan terbuang.",
    sublabel: "Bandingkan pemasok",
  },
  {
    headline: "Tinjau draf pesanan dan kirim langsung lewat WhatsApp.",
    sublabel: "Persetujuan pemilik",
  },
] as const;

export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-4 shrink-0", className)}
      aria-hidden="true"
    >
      <path
        d="M21.805 12.23c0-.68-.06-1.36-.185-2.02H12v3.83h5.505a4.71 4.71 0 0 1-2.04 3.09v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.46Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.92.62-2.09.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10.22 10.22 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.26 13.73a6.14 6.14 0 0 1 0-3.46V7.63H2.85a10.23 10.23 0 0 0 0 8.74l3.41-2.64Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2A10.22 10.22 0 0 0 2.85 7.63l3.41 2.64c.81-2.42 3.07-4.22 5.74-4.22Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function AuthSplitLayout({
  children,
  backHref,
  onBack,
  backLabel = "Kembali",
  illustration = "onboarding",
  redirectIfAuthenticated = true,
  className,
}: AuthSplitLayoutProps) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [activeSlide, setActiveSlide] = React.useState(0);

  React.useEffect(() => {
    if (redirectIfAuthenticated && !isPending && session) {
      router.replace("/dashboard");
    }
  }, [redirectIfAuthenticated, isPending, session, router]);

  const handlePrev = () => {
    setActiveSlide((prev) => (prev === 0 ? BENEFITS.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveSlide((prev) => (prev === BENEFITS.length - 1 ? 0 : prev + 1));
  };

  const currentBenefit = BENEFITS[activeSlide];
  const showBackButton = Boolean(backHref || onBack);

  const backButtonClasses =
    "inline-flex items-center justify-center size-11 rounded-full bg-[#DCEAE8] text-[#102A2C] hover:bg-[#CBE0DD] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2";

  return (
    <div className="min-h-screen bg-white text-[#102A2C] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left column: Pure white canvas, centered narrow form column */}
      <div className="relative flex flex-col flex-1 bg-white lg:col-span-5">
        {showBackButton && (
          <div className="lg:hidden px-5 pt-5">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={backLabel}
                className={backButtonClasses}
              >
                <ArrowLeft className="size-[18px]" strokeWidth={1.75} />
              </button>
            ) : (
              <Link
                href={backHref!}
                aria-label={backLabel}
                className={backButtonClasses}
              >
                <ArrowLeft className="size-[18px]" strokeWidth={1.75} />
              </Link>
            )}
          </div>
        )}

        <main
          className={cn(
            "flex-1 flex flex-col justify-center w-full max-w-[380px] mx-auto px-6 py-10",
            className
          )}
        >
          {children}
        </main>
      </div>

      {/* Right column: Pure white padding around rounded-[28px] editorial card */}
      <aside
        aria-label="Manfaat utama Restoka"
        className="hidden lg:flex lg:col-span-7 p-4 lg:p-6 bg-white"
      >
        <div className="relative flex flex-col justify-end w-full min-h-[640px] rounded-[28px] overflow-hidden bg-[#0F6B6F]">
          <Image
            src={ILLUSTRATION_MAP[illustration]}
            alt=""
            fill
            sizes="(min-width: 1024px) 55vw, 0vw"
            priority
            unoptimized
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0A4447]/80 via-[#0A4447]/20 to-transparent"
          />

          {/* Top-left Notched Cutout Back Button (only when backHref or onBack is provided) */}
          {showBackButton && (
            <div className="absolute top-0 left-0 z-20 bg-white rounded-br-[28px] pr-3 pb-3">
              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={backLabel}
                  className={backButtonClasses}
                >
                  <ArrowLeft className="size-[18px]" strokeWidth={1.75} />
                </button>
              ) : (
                <Link
                  href={backHref!}
                  aria-label={backLabel}
                  className={backButtonClasses}
                >
                  <ArrowLeft className="size-[18px]" strokeWidth={1.75} />
                </Link>
              )}

              {/* Concave corner fillets for seamless notched cutout */}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute top-0 left-full size-6 text-white"
                fill="currentColor"
              >
                <path d="M0 0H24C10.7452 0 0 10.7452 0 24V0Z" />
              </svg>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute top-full left-0 size-6 text-white"
                fill="currentColor"
              >
                <path d="M0 0H24C10.7452 0 0 10.7452 0 24V0Z" />
              </svg>
            </div>
          )}

          {/* Bottom Manfaat Slider frosted overlay */}
          <div className="relative z-10 m-5 lg:m-6 rounded-2xl bg-[#0A4447]/65 backdrop-blur-md border border-white/20 p-5 text-white">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold leading-snug tracking-tight text-white">
                  {currentBenefit.headline}
                </h2>
                <p className="mt-2.5 text-xs font-medium text-[#D7ECEB]">
                  {currentBenefit.sublabel}
                </p>
                <p className="mt-0.5 text-xs text-white/75 tabular-nums">
                  {activeSlide + 1} dari {BENEFITS.length}
                </p>
              </div>

              {/* Vertically stacked arrow controls: next (top), prev (bottom) */}
              <div className="flex flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Manfaat berikutnya"
                  className="inline-flex items-center justify-center size-9 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ArrowRight className="size-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Manfaat sebelumnya"
                  className="inline-flex items-center justify-center size-9 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ArrowLeft className="size-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
