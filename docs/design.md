# Desain Restoka

Ringkasan desain untuk yang membangun atau mengubah tampilan. Sumber utamanya berkas Figma "Restoka (Copy)"; tautannya dibagikan di grup tim, bukan di repo publik ini.

| Halaman di Figma | Isi |
|---|---|
| Page 1 | 88 layar desktop beserta alurnya |
| Foundations | Fondasi v3 dan Komponen v3. Ubah komponen di sini |
| Poster | Tiga poster |
| Arsip | Desain v1, v2, dan yang ditunda. Jangan dipakai |

Hanya **v3** yang berlaku. Kalau desain dan API berbeda, desain yang menyesuaikan.

## Warna

Nilai ini sama dengan variabel CSS di `globals.css` branch `carles`.

| Peran | Nilai |
|---|---|
| Utama, saat disorot, saat ditekan | `#0F6B6F`, `#0C575A`, `#0A4447` |
| Utama versi muda | `#DCEAE8` |
| Bahaya | `#C9461F` |
| Latar aplikasi, kartu, latar lembut, latar isian | `#EAF4F3`, `#FFFFFF`, `#EEF2F2`, `#F7FAFA` |
| Garis biasa, garis isian, garis peringatan | `#DCE4E3`, `#6B7B7C`, `#F4C9BC` |
| Teks utama, isi, sekunder, nonaktif | `#102A2C`, `#334849`, `#526465`, `#8A9798` |
| Status aman, latar dan teks | `#DCEAE8`, `#0F6B6F` |
| Status peringatan, latar dan teks | `#FDECE7`, `#A63817` |
| Sisa terbuang di bilah stok | `#D1522B` |

Warna tidak boleh menjadi satu-satunya tanda. Status selalu disertai kata.

## Teks

Plus Jakarta Sans. Isi minimal 14 px, label minimal 12 px.

| Gaya | Ukuran / tinggi baris | Tebal |
|---|---|---|
| Total | 24 / 30 | Bold |
| Banner | 20 / 28 | Bold |
| Title | 18 / 24 | Bold |
| Section | 16 / 24 | SemiBold |
| Body Strong, Body | 14 / 20 | SemiBold, Regular |
| Table Head, Badge | 12 / 16 | SemiBold |
| Label, Micro | 12 / 16 | Medium, Regular |

## Bentuk dan jarak

- Sudut: kontrol 10, kartu 16, panel 20, pil 999.
- Jarak antarpanel 16, jarak dalam kartu 20.
- Bayangan: kartu, sidebar, dan modal. Tidak ada tingkat lain.

## Komponen

Button, Badge, Input, Textarea, OTP, Checkbox, Link, Nav Item, Sidebar, Top Bar, Agent Step, Alert, Stock Bar, Option Card, Table Cell, Empty State, dan Modal. Tiap komponen punya kondisi biasa, disorot, fokus, nonaktif, dan salah kalau memang berlaku.

## Istilah

Restoka untuk semua usaha yang punya stok, bukan hanya kafe. Cerita susu UHT hanya contoh.

| Tulis | Jangan tulis | Nama di API |
|---|---|---|
| Usaha, pemilik usaha | Kafe, pemilik kafe | `cafe` |
| Barang | Bahan | `ingredient` |
| Produk | Menu | `menuItem` |
| Isi produk | Resep | `recipe` |
| Terjual | Porsi, cup | `servings` |
| Riwayat aktivitas | Log Agent | `agent-logs` |

Nama di API dan database sengaja tidak diganti.

Dua pilihan di formulir barang diterjemahkan ke API seperti ini:

- **Dijual langsung:** simpan barang, lalu buat produk yang isinya 1 barang itu.
- **Tidak punya masa simpan:** kirim `shelfLifeDays: 3650`.

## Aturan alur

- Pemasok hanya dipilih di Detail Usulan. Halaman stok hanya meringkas dan menautkan.
- Memilih pemasok lain menolak draf lama, setelah pengguna mengonfirmasi.
- "Tandai stok habis" dan menempel balasan pemasok ada dalam satu modal. Setelah itu agen berjalan dan langkahnya terlihat di Detail Usulan.
- Kode reset dan password baru ada di satu layar.
- Tidak ada halaman Pengaturan. Menu akun berisi ubah nama usaha dan keluar.
- Harga pemasok diatur di Detail Pemasok, lengkap dengan minimal pesan per harga.
- Agen tidak pernah menyetujui atau mengirim. Tombolnya selalu ditekan pemilik usaha.
- Sengaja tidak ada: "Tolak usulan", "Buat PO Manual", dan lonceng notifikasi.

## Daftar layar

Nomor sama dengan nama frame di Figma.

| Bagian | Halaman | Layar |
|---|---|---|
| 01 Akun | `/onboarding`, `/daftar`, `/otp`, `/masuk`, `/lupa-password` | 01a sampai 01g, 02a sampai 02h |
| 02 Stok, menu akun, kondisi umum | `/stok`, halaman tidak ditemukan | 06a sampai 06i, 14a, 14b, 15 |
| 03 Produk | `/produk` | 09a sampai 09e |
| 04 Penjualan | `/penjualan` | 10a sampai 10d |
| 05 Pemasok | `/pemasok`, `/pemasok/[id]` | 08a sampai 08j |
| 06 Usulan | `/usulan`, `/usulan/[id]` | 11a sampai 11m |
| 07 Pesanan | `/pesanan`, `/pesanan/[id]` | 12a sampai 12p |
| 08 Riwayat aktivitas | `/riwayat-aktivitas` | 13a, 13b |
| 10 Butuh API baru | `/integrasi-google` | 15a sampai 15i, 06j, 06k |

Layar bagian 10 (Google Sheets, Gmail, contoh data toko) belum punya API. Jangan ditampilkan ke pengguna sebelum API-nya ada; lihat [roadmap.md](roadmap.md).

Setiap halaman data perlu empat kondisi: memuat, kosong, gagal, dan terisi. Kondisi memuat dan gagal digambar sekali di 06d dan 06e, lalu dipakai untuk semua halaman.

## Versi ponsel

Belum digambar. Yang disepakati: hanya masuk, stok, usulan, detail pesanan, dan tandai stok habis, dengan bilah bawah Stok, Usulan, Pesanan, dan Lainnya.
