# Roadmap dan Keputusan

Apa yang sudah selesai, apa yang tersisa, dan alasan di balik keputusan penting. Diperbarui 29 Desember 2026.

**Tenggat: 6 Januari 2027.** Juri mencoba aplikasi yang berjalan, jadi cerita di [briefing.md](briefing.md) harus jalan dari awal sampai akhir.

## Keadaan sekarang

| Bagian | Keadaan |
|---|---|
| Database, API, login, agen | Selesai dan diuji |
| Data contoh, penyesuaian untuk semua usaha | Selesai di branch `salman`, menunggu PR digabung |
| Desain desktop | Selesai, 88 layar |
| Halaman frontend | Ada di branch `carles`, masih memakai data tiruan |
| Frontend tersambung ke API | Belum |
| Desain dan halaman ponsel | Belum |

## Sebelum 6 Januari

Diurutkan dari yang paling menghambat.

1. Gabungkan PR backend ke `main`, lalu `main` ke `carles`.
2. Sambungkan frontend ke API. Ikuti [frontend-integration.md](frontend-integration.md); langkah 2 sampai 5 cukup untuk demo.
3. Pasang `RESEND_API_KEY` dan `EMAIL_FROM` di Vercel dengan domain terverifikasi. Tanpa ini juri tidak bisa mendaftar lewat email. Lihat [email-setup.md](email-setup.md).
4. Coba masuk dengan Google di alamat produksi. Alur ini tidak tercakup tes otomatis.
5. Sembunyikan halaman Integrasi Google.
6. Jalankan briefing dari akun baru di alamat produksi, sebaiknya oleh orang yang belum pernah mencobanya.
7. Lengkapi poster: nama tim, kampus, anggota, nama kompetisi, dan QR.
8. Tinjau catatan pemakaian AI, yang disimpan Salman di luar repo, sebelum pernyataan orisinalitas dikirim. Setiap anggota menambahkan bagiannya sendiri.

Versi ponsel dikerjakan kalau langkah 1 sampai 6 sudah aman.

## Ditunda

| Fitur | Yang dibutuhkan |
|---|---|
| Contoh data toko kelontong | Paling kecil. `POST /api/sample-data` menerima pilihan cerita, dan `src/lib/sample-data.ts` berisi cerita kedua |
| Penjualan dari Google Sheets | Izin Google tambahan, penyimpanan token, pemilih spreadsheet, dan penanganan baris bermasalah |
| Balasan pemasok dari Gmail | Paling berisiko. Membaca isi email memakai izin Google yang dibatasi, dan aplikasi publik perlu lolos verifikasi Google dulu |
| Lebih dari satu pengguna per usaha | Tabel peran sudah ada, tetapi satu usaha masih terikat pada satu pengguna |
| Menghapus barang, pemasok, produk | Belum ada endpoint. Data lama masih dirujuk pesanan dan usulan, jadi lebih aman diarsipkan |
| Menambah stok saat pesanan tiba | Belum ada status "diterima". Sekarang stok diperbarui manual lewat ubah barang |
| Mengurangi stok dari penjualan | Mencatat penjualan hanya memperbarui perkiraan pemakaian, bukan jumlah stok |

## Keputusan dan alasannya

| Keputusan | Alasan |
|---|---|
| Untuk semua usaha, bukan hanya kafe | Perhitungannya sama untuk usaha apa pun yang punya stok |
| Nama `cafe`, `ingredient`, `menu_item` tetap di kode | Mengganti nama tabel dan API menjelang tenggat berisiko tanpa manfaat bagi pengguna |
| Desain mengikuti API | API sudah selesai dan diuji |
| Model tidak menghitung angka | Model bisa salah hitung. Ia hanya memilih dan menjelaskan; backend yang menghitung |
| Agen hanya membuat usulan dan draf | Uang pemilik usaha hanya keluar atas keputusannya sendiri |
| Pesan pemasok dianggap tidak tepercaya | Isinya bisa mencoba mengarahkan agen. Harga baru harus disimpan pemilik usaha, tidak pernah diambil dari pesan |
| Pemasok dibandingkan dengan biaya per unit terpakai | Harga per pak yang murah bisa menjadi mahal kalau sebagian basi |
| WhatsApp dibuka lewat tautan | Pemilik usaha yang menekan kirim. Tidak perlu akun WhatsApp Business |
| Riwayat harga tidak pernah ditimpa | Usulan lama tetap menunjukkan harga yang dipakai saat itu, dan kenaikan harga bisa dihitung |
| Setiap aksi pesanan membawa `version` | Pengguna tidak bisa menyetujui isi yang belum dilihatnya |
| Google tidak otomatis digabung dengan akun password | Orang lain bisa mendaftarkan email korban lebih dulu |
| Verifikasi email meminta password lagi | Alasan yang sama: password pendaftar pertama tidak boleh dipercaya |
| Data contoh hanya untuk usaha kosong | Data asli tidak boleh tercampur |

## Keterbatasan yang diketahui

- Perkiraan pemakaian adalah rata-rata sampai 14 hari. Hari ramai dan musim belum diperhitungkan.
- Jumlah pesanan selalu untuk paling lama 4 hari (`TARGET_DAYS` di `src/lib/calculations.ts`).
- Satuan hanya `ml`, `gram`, dan `pcs`.
- Satu usulan membahas satu barang.
- Kuota agen dan email berlaku untuk seluruh aplikasi: 300 kali agen dan 90 email dalam 24 jam. Cukup untuk demo, tidak untuk banyak pengguna.
- Tidak ada pemeriksaan stok otomatis. Agen hanya berjalan saat diminta.
- Tes tidak berjalan otomatis di PR; lihat [development.md](development.md#tes).
- Laporan audit keamanan disimpan di luar repo. Minta ke Salman.

## Penanggung jawab

| Bagian | Orang |
|---|---|
| Frontend dan Vercel | Carles |
| Backend, database, dokumen, desain | Salman |
| Agen AI | Fabian |
