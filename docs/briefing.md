# Panduan Uji Restoka untuk Juri

Restoka membantu pemilik kafe saat stok bahan menipis atau pemasok tidak bisa mengirim. Panduan ini mengajak juri mencoba satu cerita lengkap: susu UHT hampir habis, pemasok langganan kehabisan stok, lalu Restoka menyarankan pemasok pengganti beserta hitungan biayanya.

Waktu yang dibutuhkan: sekitar 15 menit.

## 1. Daftar dan masuk

1. Buka Restoka, pilih **Daftar**, lalu isi nama, email, dan password (minimal 8 karakter).
2. Buka email dari Restoka berjudul "Kode verifikasi Restoka". Masukkan 6 angka di dalamnya. Kode berlaku 5 menit dan boleh salah paling banyak 3 kali; setelah itu minta kode baru.
3. Masuk dengan email dan password tadi. Kafe kosong bernama "Kafe Saya" langsung tersedia.

Kalau email tidak masuk, cek folder spam.

## 2. Isi data kafe

Ketik data berikut. Angkanya sengaja dipilih supaya hasilnya bisa dicocokkan di langkah 4.

**Bahan**

| Nama | Satuan | Stok | Waktu kirim | Tahan |
|---|---|---|---|---|
| Susu UHT | ml | 24.000 | 1 hari | 5 hari |

**Pemasok** (nomor diawali 620 supaya tautan WhatsApp tidak pernah sampai ke orang sungguhan)

| Nama | Nomor WhatsApp | Ongkir |
|---|---|---|
| Pemasok A | 6200000000001 | Rp0 |
| Pemasok B | 6200000000002 | Rp15.000 |
| Pemasok C | 6200000000003 | Rp10.000 |

**Harga Susu UHT** (satu pak = 1.000 ml)

| Pemasok | Harga per pak | Minimal pesan |
|---|---|---|
| Pemasok A | Rp18.000 | 60 pak |
| Pemasok B | Rp19.500 | 1 pak |
| Pemasok C | Rp17.500 | 12 pak |

**Menu**: Kopi Susu, Rp22.000, resep 200 ml Susu UHT per gelas.

**Penjualan**: Kopi Susu 60 gelas per hari, untuk kemarin, 2 hari lalu, dan 3 hari lalu.

Setelah itu halaman stok menampilkan Susu UHT: terpakai 12.000 ml per hari, cukup untuk 2 hari, berstatus **kritis**.

## 3. Pesan ke Pemasok C, lalu Pemasok C kehabisan

1. Minta agen memeriksa stok. Agen mengusulkan pesanan susu. Pilih **Pemasok C**, setujui, lalu kirim. Tautan WhatsApp terbuka berisi pesanan.
2. Anggap Pemasok C membalas bahwa stoknya kosong. Tandai pesanan ke Pemasok C sebagai **Stok habis**.
3. Tempel balasan pemasok, misalnya: "Maaf kak, susu UHT lagi kosong sampai minggu depan."

> Catatan untuk tim: langkah 3.1 butuh agen yang membuat usulan stok menipis (`low_stock`) dari status kritis. Bagian ini milik Fabian dan perlu dipastikan sudah jalan sebelum penjurian.

## 4. Cocokkan hasilnya

Agen membandingkan pemasok selain C dan memberi dua pilihan untuk kebutuhan 4 hari:

| Pilihan | Jumlah | Total | Sisa terbuang |
|---|---|---|---|
| **Pemasok B** (disarankan) | 36 pak | Rp717.000 | 0 |
| Pemasok A | 60 pak | Rp1.080.000 | 12.000 ml |

Pemasok A lebih murah per pak, tetapi minimal 60 pak membuat 12 liter susu basi sebelum terpakai. Karena itu Pemasok B lebih hemat.

Pilih Pemasok B, setujui, lalu kirim. Pesanan lama ke Pemasok C berubah menjadi **Diganti**, dan setiap langkah tercatat di riwayat aktivitas.

## 5. Cek masuk dengan Google (opsional)

1. Keluar, lalu pilih **Masuk dengan Google** memakai Gmail yang sama dengan email di langkah 1.
2. Restoka tidak langsung masuk. Restoka meminta password akun itu dulu, supaya orang lain tidak bisa mengambil akun hanya dengan mendaftarkan email yang sama.
3. Masukkan password. Setelah itu Google terhubung, dan masuk dengan Google maupun password membuka kafe yang sama.

## 6. Lupa password (opsional)

Pilih **Lupa password**, masukkan email, lalu masukkan kode dari email "Kode reset password Restoka" beserta password baru. Password lama tidak berlaku lagi.
