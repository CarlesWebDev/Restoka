# Menyiapkan Email Restoka dengan Resend

Restoka mengirim kode verifikasi dan kode reset password lewat Resend. Tanpa langkah ini, di production kode tidak pernah terkirim: pendaftaran tetap berhasil, tetapi email tidak datang dan server mencatat error `RESEND_API_KEY is not set`.

Di komputer sendiri tanpa key, email tidak dikirim sama sekali (muncul peringatan "Mail skipped"). Tes otomatis memakai cara ini.

## 1. Buat akun dan tambahkan domain

1. Daftar di resend.com.
2. Buka **Domains**, pilih **Add Domain**, lalu masukkan domain tim (atau subdomain, misalnya `mail.<domain>`).
3. Resend menampilkan beberapa record DNS. Salin setiap record **persis seperti yang ditampilkan** (jenis, nama, dan nilainya) ke pengaturan DNS di tempat domain itu dikelola. Jangan mengarang nilainya; setiap akun mendapat nilai sendiri.
4. Kembali ke Resend dan tunggu sampai status domain menjadi **Verified**. Perubahan DNS bisa butuh beberapa menit sampai beberapa jam.

## 2. Buat API key

1. Buka **API Keys**, pilih **Create API Key**.
2. Beri nama, misalnya `restoka-production`, dengan izin kirim saja (**Sending access**) dan batasi ke domain tadi.
3. Salin key-nya. Resend hanya menampilkannya sekali.

Key ini rahasia. Repo Restoka publik: jangan tempel key di kode, issue, chat, atau commit.

## 3. Pasang di Vercel dan di komputer

Isi dua variabel ini:

| Nama | Isi |
|---|---|
| `RESEND_API_KEY` | Key dari langkah 2 |
| `EMAIL_FROM` | `Restoka <noreply@<domain>>`, memakai domain yang sudah Verified |

- **Vercel**: Project Settings, Environment Variables, tambahkan keduanya untuk Production (dan Preview kalau ingin mencoba di sana), lalu deploy ulang.
- **Komputer sendiri** (opsional, kalau ingin email sungguhan saat `bun run dev`): tambahkan keduanya ke `.env.local`. File ini tidak ikut ke git.

## 4. Coba

1. Daftar akun baru di Restoka memakai email yang bisa kamu buka.
2. Email "Kode verifikasi Restoka" harus datang dalam satu menit. Kalau tidak, cek folder spam, lalu buka **Emails** di Resend untuk melihat statusnya.
3. Coba juga **Lupa password** dan pastikan email "Kode reset password Restoka" datang.

Restoka mengirim paling banyak 90 email kode dalam 24 jam, di bawah kuota paket gratis Resend (100 per hari). 20 yang terakhir hanya untuk reset password. Kalau paketnya dinaikkan, ubah `CODE_MAILS_PER_DAY` di `src/lib/code-limit.ts`.

Kalau Resend menolak, server mencatat `Resend failed with status <angka>` tanpa isi kodenya. Penyebab paling umum: domain belum Verified atau `EMAIL_FROM` memakai domain lain.
