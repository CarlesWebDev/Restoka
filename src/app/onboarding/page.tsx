"use client";

import Link from "next/link";
import { AuthSplitLayout } from "@/components/restoka/auth-split-layout";
import { RestokaLogo } from "@/components/restoka/restoka-logo";

export default function OnboardingPage() {
  return (
    <AuthSplitLayout illustration="onboarding">
      <div className="flex min-h-[calc(100vh-5rem)] flex-col items-center justify-between text-center">
        <div aria-hidden="true" />

        <div className="flex w-full flex-col items-center">
          <p className="text-sm font-medium text-[#526465]">Halo, saya</p>

          <div className="mt-3">
            <RestokaLogo layout="vertical" size="xl" />
          </div>

          <p className="mt-4 text-base font-bold text-[#102A2C]">
            Asisten stok untuk pemilik usaha
          </p>

          <p className="mt-2 max-w-[300px] text-sm text-[#526465] leading-relaxed">
            Hitung stok harian, bandingkan pemasok, dan siapkan draf pesanan.
          </p>

          <Link
            href="/daftar"
            className="mt-8 w-full inline-flex items-center justify-center h-11 px-6 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
          >
            Ayo mulai sekarang
          </Link>
        </div>

        <p className="pt-8 text-sm text-[#526465]">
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
