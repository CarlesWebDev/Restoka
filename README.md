# Restoka

Aplikasi manajemen stok bahan dan pengadaan untuk semua jenis usaha berbasis Next.js, PostgreSQL (Neon), dan AI Agent (DeepSeek). Restoka menghitung kebutuhan stok harian, membandingkan pemasok berdasarkan biaya per unit yang benar-benar terpakai (termasuk risiko bahan basi dan ongkir), lalu menyiapkan usulan dan draf pesanan pembelian untuk disetujui pemilik usaha.

## Dokumentasi

Mulai dari sini:

- [Panduan Pengembangan](docs/development.md): menyiapkan komputer dan database, menjalankan tes, branch, dan rilis.
- [Menyambungkan Frontend ke API](docs/frontend-integration.md): mengganti data tiruan dengan API, per halaman.
- [Roadmap dan Keputusan](docs/roadmap.md): sisa pekerjaan, yang ditunda, dan alasan di balik keputusan penting.

Rujukan:

- [Arsitektur](docs/architecture.md): struktur folder, skema database, rumus, dan pengaman agen AI.
- [Kontrak API](docs/api.md): semua endpoint, format error, versi pesanan, dan fungsi untuk agen.
- [Agen AI](docs/agent.md): konfigurasi model, tool, batasan, dan hasil uji.
- [Desain](docs/design.md): design system v3, istilah, aturan alur, dan daftar layar.
- [Setup Email](docs/email-setup.md): memasang Resend untuk kode OTP.
- [Panduan Uji untuk Juri](docs/briefing.md): cerita lengkap dalam sekitar 5 menit.

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env.local` dan isi `DATABASE_URL`, `BETTER_AUTH_SECRET`, dan `BETTER_AUTH_URL`.
2. Jalankan:

```bash
bun install
bun dev
```

Buka [http://localhost:3000](http://localhost:3000). Untuk database baru dan variabel lainnya, lihat [Panduan Pengembangan](docs/development.md).

## Status Saat Ini

- **Backend, database, login, dan agen AI**: selesai dan diuji.
- **Frontend**: halaman dibangun di branch `carles` dan belum tersambung ke API.

Rinciannya di [Roadmap](docs/roadmap.md).
