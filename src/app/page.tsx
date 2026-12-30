import Link from "next/link";
import {
  Check,
  Clock,
  Coffee,
  FileSpreadsheet,
  MessageSquareText,
  Package,
  Scale,
  Store,
} from "lucide-react";
import { RestokaLogo } from "@/components/restoka/restoka-logo";

const STEPS = [
  {
    number: "01",
    title: "Pantau sisa hari stok otomatis",
    description:
      "Catat penjualan harian atau impor dari Google Sheets. Restoka menghitung sisa hari setiap bahan baku dan barang dagangan tanpa rumus rumit.",
    icon: Clock,
  },
  {
    number: "02",
    title: "Hitung opsi pemasok paling hemat",
    description:
      "Saat pemasok utama kosong atau harga naik, Restoka membandingkan MOQ, harga satuan, dan umur simpan agar tidak ada bahan yang basi.",
    icon: Scale,
  },
  {
    number: "03",
    title: "Setujui draf dan kirim lewat WhatsApp",
    description:
      "Pemilik meninjau jumlah beli dan total biaya lebih dulu, lalu mengirim pesanan langsung melalui WhatsApp sendiri.",
    icon: MessageSquareText,
  },
] as const;

const FEATURES = [
  {
    title: "Stok dan kecukupan hari",
    description:
      "Lihat bahan mana yang aman dan mana yang kritis berdasarkan pemakaian harian serta batas aman yang Anda tetapkan.",
    href: "/stok",
    cta: "Buka halaman stok",
    icon: Package,
  },
  {
    title: "Perbandingan pemasok AI",
    description:
      "Dapatkan rekomendasi pemasok dengan perhitungan sisa terbuang yang transparan saat stok menipis atau pemasok lama terkendala.",
    href: "/usulan",
    cta: "Lihat usulan pemasok",
    icon: Scale,
  },
  {
    title: "Draf pesanan WhatsApp",
    description:
      "Setiap usulan berubah menjadi draf pesanan terstruktur yang bisa diubah, disetujui, atau ditolak sebelum dikirim ke pemasok.",
    href: "/pesanan",
    cta: "Tinjau draf pesanan",
    icon: MessageSquareText,
  },
  {
    title: "Integrasi Google Sheets dan Gmail",
    description:
      "Tarik catatan penjualan dari Google Sheets dan pantau email perubahan harga pemasok di Gmail dalam satu alur kerja.",
    href: "/integrasi-google",
    cta: "Kelola integrasi Google",
    icon: FileSpreadsheet,
  },
] as const;

const BUSINESS_TYPES = [
  {
    label: "Kedai kopi dan F&B",
    title: "Stok bahan baku mengikuti resep menu",
    description:
      "Cocok untuk kedai kopi, bakery, dan dapur harian yang menjual menu olahan dari beberapa bahan dengan masa simpan pendek.",
    points: [
      "Pemakaian susu, biji kopi, sirup, dan cup terpotong otomatis dari penjualan menu",
      "Memperhitungkan umur simpan agar pembelian grosir tidak berujung basi",
      "Rekomendasi pengganti bahan atau pemasok cadangan saat stok kosong",
    ],
    icon: Coffee,
  },
  {
    label: "Toko kelontong dan ritel",
    title: "Barang dijual langsung tetap terkendali",
    description:
      "Cocok untuk toko kelontong, minimarket lokal, dan gerai kebutuhan harian yang mengelola puluhan hingga ratusan SKU.",
    points: [
      "Pantau sisa hari per barang tanpa perlu menghitung stok opname manual setiap sore",
      "Bandingkan harga agen dan minimum order sebelum restok mingguan",
      "Kirim daftar belanja rapi lewat WhatsApp ke agen langganan Anda",
    ],
    icon: Store,
  },
] as const;

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#EAF4F3] text-[#102A2C]">
      {/* Pure white topbar (Fondasi v3, h-14) */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#DCE4E3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            aria-label="Restoka beranda"
          >
            <RestokaLogo size="md" />
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526465]"
          >
            <a
              href="#cara-kerja"
              className="hover:text-[#0F6B6F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded px-1 py-0.5"
            >
              Cara kerja
            </a>
            <a
              href="#fitur"
              className="hover:text-[#0F6B6F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded px-1 py-0.5"
            >
              Fitur
            </a>
            <a
              href="#untuk-usaha"
              className="hover:text-[#0F6B6F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded px-1 py-0.5"
            >
              Untuk usaha
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/masuk"
              className="inline-flex items-center justify-center h-9 px-4 rounded-full border border-[#DCE4E3] bg-white hover:bg-[#F7FAFA] text-sm font-medium text-[#102A2C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F]"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center h-9 px-4 sm:px-5 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              Coba demo
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric split hero on #EAF4F3 canvas */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left column */}
            <div className="lg:col-span-6">
              <p className="inline-flex items-center text-xs font-medium text-[#0F6B6F] bg-[#DCEAE8] rounded-full px-3.5 py-1 mb-5">
                Asisten stok dan pengadaan untuk kedai dan toko
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-[#102A2C] leading-[1.15]">
                Stok harian terkendali, pengadaan lebih hemat tanpa bahan
                terbuang.
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[#334849] leading-relaxed max-w-xl">
                Restoka membantu pemilik kedai kopi dan toko kelontong memantau
                sisa hari stok, membandingkan opsi pemasok paling efisien, dan
                menyiapkan draf pesan WhatsApp sebelum barang habis.
              </p>

              {/* Text-only pill CTAs (no icons inside buttons) */}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-[#0F6B6F] hover:bg-[#0C575A] active:bg-[#0A4447] text-white text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
                >
                  Buka dashboard
                </Link>
                <Link
                  href="/daftar"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-white border border-[#DCE4E3] hover:bg-[#F7FAFA] text-[#102A2C] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
                >
                  Daftar gratis
                </Link>
              </div>

              <ul className="mt-8 pt-6 border-t border-[#DCE4E3] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm text-[#526465]">
                <li className="flex items-center gap-2">
                  <Check
                    className="size-4 text-[#0F6B6F] shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>Tanpa kartu kredit</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check
                    className="size-4 text-[#0F6B6F] shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>Persetujuan di pemilik</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check
                    className="size-4 text-[#0F6B6F] shrink-0"
                    strokeWidth={1.75}
                  />
                  <span>Kirim lewat WhatsApp</span>
                </li>
              </ul>
            </div>

            {/* Right column: Crisp 11d side-by-side supplier comparison preview */}
            <div className="lg:col-span-6">
              <div className="bg-white border border-[#DCE4E3] rounded-2xl p-5 sm:p-6">
                {/* Stock item header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#526465]">
                      Pantauan stok harian
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-[#102A2C]">
                      Susu UHT Full Cream
                    </h2>
                  </div>
                  <span className="inline-flex items-center rounded-full bg-[#FDECE7] border border-[#F4C9BC] text-[#A63817] px-2.5 py-1 text-xs font-medium tabular-nums shrink-0">
                    Kritis · 2 hari lagi
                  </span>
                </div>

                {/* Stock bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-[#526465] tabular-nums mb-1.5">
                    <span>Sisa 8.000 ml</span>
                    <span>Pemakaian 4.000 ml/hari</span>
                  </div>
                  <div
                    className="h-2 w-full rounded-full bg-[#EEF2F2] overflow-hidden"
                    role="progressbar"
                    aria-valuenow={24}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Kecukupan stok Susu UHT"
                  >
                    <div className="h-full w-[24%] rounded-full bg-[#D1522B]" />
                  </div>
                </div>

                <div className="my-5 border-t border-[#DCE4E3]" />

                {/* 11d Side-by-side supplier comparison cards */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-[#102A2C]">
                    Perbandingan pemasok
                  </p>
                  <span className="text-xs text-[#526465]">
                    Umur simpan 7 hari
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Recommended supplier: Pemasok B */}
                  <div className="rounded-xl border-2 border-[#0F6B6F] bg-[#EAF4F3]/50 p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#102A2C]">
                          Pemasok B
                        </span>
                        <span className="inline-flex items-center rounded-full bg-[#DCEAE8] text-[#0F6B6F] px-2.5 py-0.5 text-[11px] font-semibold">
                          Disarankan
                        </span>
                      </div>
                      <p className="mt-3 text-xl font-bold text-[#102A2C] tabular-nums">
                        Rp717.000
                      </p>
                      <p className="mt-1 text-xs text-[#526465] tabular-nums">
                        30 pak · Rp23.900/pak
                      </p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-[#DCE4E3] text-xs font-medium text-[#0F6B6F]">
                      0 sisa terbuang
                    </div>
                  </div>

                  {/* Alternative supplier: Pemasok A */}
                  <div className="rounded-xl border border-[#DCE4E3] bg-white p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#334849]">
                          Pemasok A
                        </span>
                        <span className="text-[11px] font-medium text-[#526465]">
                          Minimal 60 pak
                        </span>
                      </div>
                      <p className="mt-3 text-xl font-bold text-[#334849] tabular-nums">
                        Rp1.080.000
                      </p>
                      <p className="mt-1 text-xs text-[#526465] tabular-nums">
                        60 pak · Rp18.000/pak
                      </p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-[#DCE4E3] text-xs font-medium text-[#A63817]">
                      12.000 ml terbuang
                    </div>
                  </div>
                </div>

                {/* Card footer */}
                <div className="mt-4 pt-3.5 border-t border-[#DCE4E3] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#526465] tabular-nums">
                    Selisih hemat{" "}
                    <strong className="font-semibold text-[#102A2C]">
                      Rp363.000
                    </strong>
                  </span>
                  <Link
                    href="/usulan"
                    className="text-xs font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
                  >
                    Lihat usulan
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-step funnel section */}
        <section
          id="cara-kerja"
          className="bg-white border-y border-[#DCE4E3] py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#0F6B6F]">Cara kerja</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#102A2C]">
                Tiga langkah dari pantau stok sampai pesanan siap kirim
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#334849] leading-relaxed">
                Alur kerja dirancang ringkas agar pemilik usaha tidak perlu
                berpindah-pindah catatan setiap kali bahan hampir habis.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.number}
                    className="rounded-2xl border border-[#DCE4E3] bg-[#EAF4F3]/40 p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="inline-flex items-center justify-center size-10 rounded-xl bg-[#DCEAE8] text-[#0F6B6F]">
                          <Icon className="size-[18px]" strokeWidth={1.5} />
                        </span>
                        <span className="text-xs font-semibold text-[#526465] tabular-nums">
                          Langkah {step.number}
                        </span>
                      </div>
                      <h3 className="mt-5 text-base font-semibold text-[#102A2C]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#334849] leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Feature overview */}
        <section id="fitur" className="py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#0F6B6F]">Fitur</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#102A2C]">
                Semua kebutuhan pengadaan dalam satu ruang kerja
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#334849] leading-relaxed">
                Coba langsung setiap modul pada demo interaktif tanpa perlu
                menyiapkan data dari awal.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-[#DCE4E3] bg-white p-6 flex flex-col justify-between gap-6"
                  >
                    <div>
                      <span className="inline-flex items-center justify-center size-10 rounded-xl bg-[#DCEAE8] text-[#0F6B6F]">
                        <Icon className="size-[18px]" strokeWidth={1.5} />
                      </span>
                      <h3 className="mt-4 text-lg font-semibold text-[#102A2C]">
                        {feature.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#334849] leading-relaxed">
                        {feature.description}
                      </p>
                    </div>

                    <div>
                      <Link
                        href={feature.href}
                        className="text-sm font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] rounded"
                      >
                        {feature.cta}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Business types */}
        <section
          id="untuk-usaha"
          className="bg-white border-y border-[#DCE4E3] py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#0F6B6F]">
                Untuk usaha
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#102A2C]">
                Menyesuaikan cara kerja kedai dan toko harian
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {BUSINESS_TYPES.map((biz) => {
                const Icon = biz.icon;
                return (
                  <div
                    key={biz.label}
                    className="rounded-2xl border border-[#DCE4E3] bg-[#EAF4F3]/45 p-6 sm:p-8"
                  >
                    <div className="inline-flex items-center gap-2 rounded-full bg-white border border-[#DCE4E3] px-3 py-1 text-xs font-medium text-[#102A2C]">
                      <Icon
                        className="size-3.5 text-[#0F6B6F]"
                        strokeWidth={1.5}
                      />
                      <span>{biz.label}</span>
                    </div>

                    <h3 className="mt-4 text-xl font-semibold text-[#102A2C]">
                      {biz.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#334849] leading-relaxed">
                      {biz.description}
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {biz.points.map((point) => (
                        <li
                          key={point}
                          className="flex items-start gap-2.5 text-sm text-[#334849]"
                        >
                          <Check
                            className="size-4 text-[#0F6B6F] shrink-0 mt-0.5"
                            strokeWidth={1.75}
                          />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Calm closing CTA */}
        <section className="py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-[#0F6B6F] text-white p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="max-w-xl">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Mulai rapikan stok dan pengadaan usaha Anda
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[#DCEAE8] leading-relaxed">
                  Jelajahi demo interaktif dengan data kedai kopi siap pakai,
                  atau buat akun untuk mengatur bahan dan pemasok usaha Anda
                  sendiri.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  href="/onboarding"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-full bg-white text-[#102A2C] hover:bg-[#EAF4F3] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F6B6F]"
                >
                  Mulai sekarang
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center h-11 px-6 rounded-full border border-white/35 text-white hover:bg-[#0C575A] text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F6B6F]"
                >
                  Buka dashboard
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean footer */}
      <footer className="bg-white border-t border-[#DCE4E3]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <RestokaLogo size="sm" />
            <p className="mt-2 text-xs text-[#526465]">
              Asisten stok dan pengadaan untuk kedai kopi, F&amp;B, dan toko
              kelontong.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#526465]">
            <Link href="/dashboard" className="hover:text-[#0F6B6F]">
              Dashboard
            </Link>
            <Link href="/stok" className="hover:text-[#0F6B6F]">
              Stok
            </Link>
            <Link href="/usulan" className="hover:text-[#0F6B6F]">
              Usulan
            </Link>
            <Link href="/pesanan" className="hover:text-[#0F6B6F]">
              Pesanan
            </Link>
            <Link href="/integrasi-google" className="hover:text-[#0F6B6F]">
              Integrasi Google
            </Link>
            <Link href="/masuk" className="hover:text-[#0F6B6F]">
              Masuk
            </Link>
            <Link href="/daftar" className="hover:text-[#0F6B6F]">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
