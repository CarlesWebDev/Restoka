# Panduan Pengembangan

Cara menyiapkan komputer, database, dan tes, lalu merilis perubahan.

## Yang dibutuhkan

- [Bun](https://bun.sh) 1.4 atau lebih baru
- Node.js 22 atau lebih baru, untuk alat migrasi better-auth
- `psql`, untuk menjalankan berkas SQL
- Database PostgreSQL: branch `dev` di Neon, atau PostgreSQL lokal

## Menyiapkan pertama kali

```bash
bun install
```

Salin `.env.example` menjadi `.env.local`, lalu isi:

| Variabel | Wajib | Tanpa ini |
|---|---|---|
| `DATABASE_URL` | ya | Semua halaman data gagal. Pakai branch `dev`, jangan `production` |
| `BETTER_AUTH_SECRET` | ya | Login tidak aman. Minimal 32 karakter acak |
| `BETTER_AUTH_URL` | ya | Login dan Google gagal. Lokal: `http://localhost:3000` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | tidak | Masuk dengan Google tidak bisa |
| `RESEND_API_KEY`, `EMAIL_FROM` | wajib di produksi | Lokal: kode OTP tidak terkirim dan tidak terlihat. Produksi: pendaftaran lewat email gagal |
| `DEEPSEEK_API_KEY` | untuk agen | Agen tidak bisa jalan |
| `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` | tidak | Memakai API resmi DeepSeek dan model `deepseek-chat` |

`.env.local` tidak boleh masuk git. Repo ini publik.

### Mendaftar tanpa Resend

Tanpa `RESEND_API_KEY`, server lokal hanya menulis `Mail skipped: no RESEND_API_KEY`, dan kodenya sengaja tidak dicatat. Pilihannya: pakai masuk dengan Google, pasang key Resend sendiri ([email-setup.md](email-setup.md)), atau tandai akun uji sebagai terverifikasi di database `dev`:

```sql
UPDATE "user" SET "emailVerified" = true WHERE email = 'uji@example.com';
```

## Membuat database baru

Branch `dev` di Neon sudah siap pakai. Langkah ini hanya untuk database kosong, dan urutannya penting: `schema.sql` memakai tabel `user` buatan better-auth.

```bash
export DATABASE_URL="postgresql://..."
npx auth@1.7.30 migrate --config src/lib/auth.ts
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.test.sql
```

Di PowerShell, baris pertama menjadi `$env:DATABASE_URL="postgresql://..."` dan `"$DATABASE_URL"` menjadi `$env:DATABASE_URL`.

Samakan versi `auth` dengan `better-auth` yang terpasang. Berkas terakhir menguji aturan database dan tidak meninggalkan data. Hasil akhirnya 24 tabel: 4 dari better-auth dan 20 dari Restoka.

### Mengubah skema

Belum ada alat migrasi untuk tabel Restoka. `db/schema.sql` membuat semuanya dari nol dan tidak bisa dijalankan dua kali di database yang sama. Kalau skema berubah:

1. Ubah `db/schema.sql`, dan tambahkan aturan barunya ke `db/schema.test.sql`.
2. Tulis `ALTER TABLE` yang setara, jalankan di `dev`, lalu jalankan `schema.test.sql`.
3. Jalankan di `production` hanya setelah disetujui tim dan sebelum kode yang membutuhkannya dirilis. Sertakan perintahnya di PR.

## Menjalankan

```bash
bun dev
```

Buka [http://localhost:3000](http://localhost:3000). `GET /api/health` menjawab `{ "database": "ok" }` kalau database tersambung.

## Pemeriksaan sebelum push

```bash
bunx tsc --noEmit
bun run lint
bun run build
```

### Tes

Tes memakai database sungguhan lewat `TEST_DATABASE_URL`, bukan `DATABASE_URL`, supaya data aplikasi tidak tersentuh. Jalankan **satu berkas per proses**; kalau beberapa berkas digabung, model tiruan dari satu berkas bisa terbawa ke berkas lain dan membuatnya gagal.

```bash
export TEST_DATABASE_URL="postgresql://..."
for f in src/lib/*.test.ts; do bun test "./$f" || break; done
```

```powershell
$env:TEST_DATABASE_URL="postgresql://..."
Get-ChildItem src/lib/*.test.ts | ForEach-Object { bun test "./src/lib/$($_.Name)" }
```

- Tes membuat pengguna `test-…@restoka.test` dan menghapusnya setelah selesai.
- Sebagian besar tes agen memakai model tiruan. Tes yang memanggil model sungguhan dilewati kalau `DEEPSEEK_API_KEY` kosong. Jangan lewatkan tes ini saat mengubah prompt atau tool; caranya ada di [agent.md](agent.md).
- Tanpa `TEST_DATABASE_URL`, tes database dilewati. Hasil hijau dengan banyak `skip` belum membuktikan apa pun.

Belum ada GitHub Actions. Pemeriksaan otomatis di PR hanya dari Vercel, yang membangun aplikasi tetapi tidak menjalankan tes. Jalankan tes sendiri sebelum meminta tinjauan.

## Branch dan rilis

| Branch | Isi |
|---|---|
| `main` | Yang dirilis ke produksi |
| `salman` | Backend, database, dan dokumen |
| `carles` | Frontend |
| `fabian` | Agen AI |

1. Kerjakan di branch sendiri. Gabungkan `main` terbaru sebelum membuka PR.
2. Buka PR ke `main`.
3. Setelah digabung, Vercel merilis `main` ke produksi. Proyek Vercel dikelola Carles, jadi variabel lingkungan produksi diubah lewat dia.
4. Periksa `/api/health` di situs, lalu coba cerita di [briefing.md](briefing.md).

Variabel lingkungan baru di Vercel baru berlaku setelah rilis ulang.

Yang harus cocok dengan alamat produksi:

- `BETTER_AUTH_URL`, tanpa garis miring di akhir.
- Redirect URI di Google Cloud Console: `<BETTER_AUTH_URL>/api/auth/callback/google`.

## Menambah endpoint

Ikuti pola di `src/app/api/`:

1. Bungkus handler dengan `handle` dan mulai dengan `requireAccess(...)` dari `src/lib/api.ts`. `cafeId` selalu dari sesi, tidak pernah dari permintaan.
2. Baca isi permintaan dengan `readJson` dan skema Zod.
3. Taruh logika dan SQL di `src/lib/`, bukan di route. Saring setiap query dengan `cafe_id`.
4. Untuk modul baru, tambahkan baris di `master_menu` dan `master_access`.
5. Tulis tes, termasuk akun lain yang mencoba membuka datanya, lalu perbarui [api.md](api.md).

Versi Next.js di proyek ini punya perubahan yang belum banyak dikenal. Baca panduan di `node_modules/next/dist/docs/` sebelum memakai API-nya.

## Kalau ada masalah

| Gejala | Penyebab yang mungkin |
|---|---|
| `/api/health` menjawab 503 | `DATABASE_URL` salah, atau tidak terpasang di Vercel |
| `relation "user" does not exist` | `schema.sql` dijalankan sebelum migrasi better-auth |
| Pendaftaran gagal di produksi | `RESEND_API_KEY` belum terpasang, atau domain pengirim belum terverifikasi |
| `redirect_uri_mismatch` dari Google | Redirect URI tidak sama dengan `BETTER_AUTH_URL` |
| 429 `TOO_MANY_CODES` | Batas satu kode per menit, 5 per jam, atau 90 per hari untuk seluruh aplikasi |
| 429 `AGENT_LIMIT` | Batas 20 kali per usaha, 5 untuk akun baru, atau 300 untuk seluruh aplikasi, dalam 24 jam |
| `bunx auth` gagal dengan `ERR_INVALID_PACKAGE_CONFIG` | Unduhan `bunx` rusak. Pakai `npx` |
