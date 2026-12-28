# Restoka

Aplikasi manajemen stok bahan dan pengadaan untuk semua jenis usaha berbasis Next.js, PostgreSQL (Neon), dan AI Agent (DeepSeek). Restoka menghitung kebutuhan stok harian, membandingkan pemasok berdasarkan biaya per unit yang benar-benar terpakai (termasuk risiko bahan basi dan ongkir), lalu menyiapkan usulan dan draf pesanan pembelian untuk disetujui pemilik usaha.

## Dokumentasi

- [Arsitektur & Struktur Kode](docs/architecture.md) — Stack, struktur folder, skema database, trigger, rumus perhitungan, dan guardrails agen AI.
- [AI Agent (Fabian)](docs/agent.md) — Endpoint `POST /api/agent`, konfigurasi model, daftar tool, batasan keamanan, cara menjalankan tes, dan hasil uji end-to-end.
- [Kontrak API & Tool Agen](docs/api.md) — Daftar lengkap endpoint REST API, format error, aturan versi pesanan, dan fungsi TypeScript untuk agen AI.
- [Panduan Uji untuk Juri](docs/briefing.md) — Skenario pengujian end-to-end (~15 menit) dari registrasi hingga penggantian pemasok.
- [Setup Email (Resend)](docs/email-setup.md) — Cara konfigurasi `RESEND_API_KEY` dan `EMAIL_FROM` untuk OTP verifikasi dan reset password.

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env.local` dan isi variabel yang diperlukan (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, dan opsional Google OAuth / Resend / DeepSeek).
2. Jalankan migrasi `better-auth`, lalu jalankan `db/schema.sql` pada database PostgreSQL (Neon branch `dev`).
3. Jalankan development server:

```bash
bun install
bun dev
```

Buka [http://localhost:3000](http://localhost:3000).

## Status Saat Ini

- **Backend, database schema, auth, API routes, dan test suite (`src/lib/*.test.ts`)**: sudah tersedia.
- **UI (`src/app/page.tsx`)**: masih berupa halaman template awal Next.js; komponen UI dasar sudah tersedia di `src/components/ui/`.
