import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/restoka/app-shell";

export default function NotFound() {
  return (
    <Suspense fallback={null}>
      <AppShell breadcrumbOverride="Tidak ditemukan">
        <div className="w-full rounded-2xl border border-[#DCE4E3] bg-white px-8 py-16 text-center">
          <h1 className="text-xl font-bold text-[#102A2C] tracking-tight mb-2">
            Halaman tidak ditemukan
          </h1>
          <p className="text-sm text-[#526465] mb-6">
            Data ini mungkin sudah dihapus, atau alamatnya salah.
          </p>
          <Link
            href="/stok"
            className="inline-flex h-10 items-center justify-center rounded-full bg-[#0F6B6F] px-6 text-sm font-semibold text-white hover:bg-[#0C575A] transition-colors"
          >
            Kembali ke Stok
          </Link>
        </div>
      </AppShell>
    </Suspense>
  );
}
