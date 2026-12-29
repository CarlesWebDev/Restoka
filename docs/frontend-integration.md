# Menyambungkan Frontend ke API

Panduan mengganti data tiruan di frontend dengan API yang sudah jadi. Kontrak lengkapnya ada di [api.md](api.md); dokumen ini menjelaskan padanannya, urutan kerjanya, dan perbedaan yang mudah terlewat.

Keadaan per 29 Desember 2026, dilihat dari branch `carles`:

- Halaman sudah ada, tetapi semuanya membaca `src/lib/mock-store.ts` (Zustand) dan `src/data/`. Belum ada satu pun panggilan ke `/api`.
- Masuk, daftar, OTP, dan lupa password hanya berpindah halaman. Halaman aplikasi bisa dibuka tanpa login.
- Data tiruan hilang saat halaman dimuat ulang.

## Urutan yang disarankan

Urutan ini membuat cerita juri di [briefing.md](briefing.md) jalan secepat mungkin.

1. Gabungkan `main` terbaru ke `carles` setelah PR backend masuk, supaya `POST /api/sample-data` tersedia.
2. Klien auth, halaman masuk dan daftar, dan penjagaan halaman.
3. Stok, termasuk tombol **Isi data contoh**.
4. Pesanan: daftar, detail, setujui, kirim, tandai stok habis.
5. Agen dan usulan.
6. Pemasok, produk, penjualan, nama usaha, riwayat aktivitas.
7. Hapus `mock-store.ts` dan `src/data/`, lalu sembunyikan halaman Integrasi Google (belum ada API-nya).

Langkah 2 sampai 5 cukup untuk demo.

## Aturan umum

- Panggil API dari domain yang sama, misalnya `fetch("/api/ingredients")`. Cookie sesi ikut terkirim sendiri.
- Semua error berbentuk `{ "error": { "code", "message" } }`. `message` berbahasa Indonesia dan aman ditampilkan; pakai `code` untuk logika. Pengecualiannya `/api/auth/*`, lihat [Akun](#akun).
- 401 berarti belum masuk: arahkan ke `/masuk`.
- `null` berarti belum diketahui. Jangan tampilkan sebagai 0. Contohnya `daysLeft` untuk barang yang belum punya penjualan.
- Jangan menghitung ulang di frontend. Pemakaian harian, sisa hari, status, jumlah pesan, sisa terbuang, dan total biaya semuanya datang dari API.
- Waktu dari API memakai UTC. Tampilkan dalam zona waktu pengguna.
- Setelah menyimpan, pakai objek dari respons atau muat ulang daftarnya.

## Akun

Belum ada klien better-auth di repo. Buat sekali, lalu pakai di semua halaman akun:

```ts
import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
```

| Halaman | Panggilan |
|---|---|
| `/daftar` | `authClient.signUp.email({ name, email, password })`, lalu ke `/otp` |
| `/otp` | `authClient.$fetch("/email-otp/verify-email", { method: "POST", body: { email, otp, password } })`, lalu `authClient.signIn.email` |
| `/otp`, Kirim ulang | `authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" })`, tombol mati 60 detik |
| `/masuk` | `authClient.signIn.email({ email, password })` |
| Tombol Google | `authClient.signIn.social({ provider: "google", callbackURL: "/stok", errorCallbackURL: "/masuk" })` |
| `/lupa-password` | `POST /api/auth/email-otp/request-password-reset`, lalu `POST /api/auth/email-otp/reset-password` |
| Menu akun, Keluar | `authClient.signOut()` |

Yang mudah terlewat:

- **OTP butuh password.** Verifikasi harus mengirim password yang diketik saat mendaftar, dan tidak otomatis membuat sesi. Halaman `/otp` sekarang hanya menerima email dari URL. Simpan password di memori selama perpindahan halaman, jangan di URL atau `localStorage`. Kalau halaman dimuat ulang dan password hilang, minta lagi.
- **Kode tiruan `000000`** di `/otp` dan `/lupa-password` harus dihapus. Kode salah ditandai `INVALID_OTP`, dan setelah 3 kali salah `TOO_MANY_ATTEMPTS`.
- **Pendaftaran selalu menjawab 200**, juga untuk email yang sudah terdaftar. Tampilkan "Cek email kamu", jangan "berhasil dibuat".
- **`EMAIL_NOT_VERIFIED` saat masuk:** kirim kode baru, lalu buka layar kode dengan password tadi.
- **Google untuk email yang sudah punya password** kembali ke `/masuk?error=account_not_linked`. Minta password, masuk, lalu panggil `authClient.linkSocial`. Untuk `?error=email_not_verified`, tampilkan pesan di [api.md](api.md#google-with-an-email-that-already-has-a-password).
- **Pesan error auth berbahasa Inggris.** Terjemahkan dari `code` memakai tabel di [api.md](api.md#account-errors).

### Menjaga halaman aplikasi

Layout `(app)` belum memeriksa sesi. Periksa di sana dan arahkan ke `/masuk` kalau tidak ada. Pemeriksaan ini hanya untuk kenyamanan: API tetap menolak permintaan tanpa sesi. Proyek ini memakai Next.js 16 dengan `cacheComponents`, jadi baca panduan di `node_modules/next/dist/docs/` sebelum membaca cookie atau sesi di server.

## Padanan aksi

| Aksi di `mock-store.ts` | API |
|---|---|
| `setBusinessName` | `PATCH /api/cafe` |
| `applyPreset("cafe")` | `POST /api/sample-data`, hanya saat data masih kosong |
| `applyPreset("grocery")` | Belum ada |
| `addIngredient`, `updateIngredient` | `POST /api/ingredients`, `PATCH /api/ingredients/[id]` |
| `addMenuItem`, `updateMenuItem` | `POST /api/menu-items`, `PATCH /api/menu-items/[id]` |
| `saveDailySales` | `PUT /api/sales` |
| `addSupplier`, `updateSupplier` | `POST /api/suppliers`, `PATCH /api/suppliers/[id]` |
| `setSupplierPrice` | `POST /api/suppliers/[id]/prices` |
| `runAgentCheck` | `POST /api/agent` dengan `{ "stream": true }` |
| `markOrderOutOfStock` | `POST /api/purchase-orders/[id]/out-of-stock`, lalu `POST /api/agent` |
| `createReplacementProposal` | `POST /api/agent` dengan `sourceOrderId` dan `supplierMessage` |
| `createDraftFromOption` | `POST /api/purchase-orders` dengan `proposalOptionId` |
| `updateOrder` | `PATCH /api/purchase-orders/[id]`, hanya `packs` dan `note` |
| `approveOrder`, `rejectOrder` | `POST /api/purchase-orders/[id]/approve`, `/reject` |
| `sendOrder` | `POST /api/purchase-orders/[id]/send`, lalu buka `whatsappUrl` |
| `addLog` | Tidak perlu. Backend mencatat sendiri |
| Semua aksi Google Sheets dan Gmail | Belum ada |

## Padanan data

| Di data tiruan | Di API | Catatan |
|---|---|---|
| `Ingredient.unit` | `uom` | Hanya `ml`, `gram`, `pcs`, dan tidak bisa diubah setelah dibuat. Isian satuan bebas harus menjadi pilihan. `pcs` ditampilkan sebagai "buah" |
| `currentStock` | `stockQty` | Bilangan bulat |
| `dailyUsage` | `dailyUsage` | Dihitung dari penjualan, tidak bisa diisi. Bisa `null` |
| Dihitung di frontend | `daysLeft`, `status` | Status ada tiga: `critical`, `low`, `safe`. Data tiruan tidak punya `low`. Bisa `null` |
| `soldDirectly`, `unitPrice` | Tidak ada | Simpan sebagai produk yang isinya 1 barang itu: `POST /api/ingredients`, lalu `POST /api/menu-items` |
| `MenuItem.recipes[].quantity` | `recipe[].qtyPerServing` | Mengirim `recipe` mengganti seluruh isi |
| `DailySaleRecord.entries[]` | Baris datar `{ date, menuItemId, servings }` | Kelompokkan per tanggal. `PUT` mengganti satu hari penuh, jadi kirim semua produk hari itu |
| `Supplier.whatsapp` | `phone` | Disimpan sebagai `628…` |
| `SupplierPrice.packUnit`, `previousPricePerPack` | Tidak ada | Satuan mengikuti barang. Simpan harga lama di frontend sebelum menyimpan yang baru |
| `Proposal.trigger` | `type` | |
| `Proposal.status`, `title`, `needDays` | Tidak ada | Buat judul dari `type` dan `ingredientName`. Usulan dianggap selesai kalau salah satu opsinya punya pesanan yang tidak ditolak |
| `ProposalOption.supplierName` | `supplierId` | Cocokkan dengan `GET /api/suppliers` |
| `ProposalOption.packs`, `packSize` | `orderQty` | Dalam satuan barang, bukan pak. Bagi dengan `packSize` dari harga pemasok |
| `wasteAmount`, `recommended`, `reason` | `expectedWasteQty`, `isRecommended`, `explanation` | |
| `Proposal.substitute` | Opsi dengan `type: "substitute"` | Angkanya `null` dan tidak bisa dijadikan pesanan |
| `PurchaseOrder.code`, `createdAt` | Tidak ada | Sebut pesanan dengan nama pemasok dan barang. Tanggal yang ada hanya `approvedAt` dan `sentAt` |
| `PurchaseOrder` satu barang | `items[]` | Isinya daftar. Harga ada di `items[].pricePerPack` |
| `outOfStockNote` | `Proposal.supplierMessage` | Balasan pemasok disimpan di usulan |
| `AgentLog.actor` `"Restoka"`, `"Anda"` | `"agent"`, `"owner"` | `action` berupa kode. Terjemahkan ke bahasa biasa dan jangan bergantung pada isi `detail` |

`GET /api/proposals` hanya berisi ringkasan. Opsi dan pesanannya ada di `GET /api/proposals/[id]`.

## Pesanan selalu memakai `version`

Kirim `version` yang sedang dilihat pengguna di setiap aksi, dan ganti salinan Anda dengan pesanan di respons. Kalau jawabannya 409 `ORDER_CHANGED` atau `ORDER_STATUS_INVALID`, muat ulang pesanan dan minta pengguna memeriksanya lagi. Jangan mengulang aksi secara otomatis.

Mengubah pesanan yang sudah disetujui mengembalikannya ke draf, jadi pengguna harus menyetujui lagi.

Untuk WhatsApp, buka tab saat tombol diklik, baru isi alamatnya setelah API menjawab. Kalau tab dibuka setelah menunggu, browser bisa memblokirnya.

## Menjalankan agen

Satu kali jalan bisa lebih dari 30 detik. Pakai `stream: true` supaya langkahnya terlihat, dan ganti animasi berwaktu di `/usulan` dengan langkah sungguhan. `EventSource` tidak bisa dipakai karena permintaannya `POST`:

```ts
const response = await fetch("/api/agent", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ stream: true, sourceOrderId, supplierMessage }),
});
if (!response.ok) throw await response.json(); // 401, 404, 429: error JSON biasa

const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
let buffer = "";
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += value;
  const parts = buffer.split("\n\n");
  buffer = parts.pop()!; // potongan terakhir mungkin belum lengkap
  for (const part of parts) {
    const event = part.match(/^event: (.*)$/m)?.[1];
    const data = part.match(/^data: (.*)$/m)?.[1];
    if (event && data) onEvent(event, JSON.parse(data)); // start, step, done, error
  }
}
```

Error di tengah jalan datang sebagai event `error` dengan status HTTP 200, jadi `response.ok` saja tidak cukup.

Kata yang ditampilkan untuk tiap langkah:

| `tool` | Teks |
|---|---|
| `parse_supplier_message` | Membaca balasan pemasok |
| `check_stock` | Mengecek stok |
| `compare_suppliers` | Membandingkan pemasok |
| `calculate_menu_impact` | Menghitung dampak ke produk |
| `create_proposal` | Menyusun usulan |
| `create_purchase_order_draft` | Menyiapkan draf pesanan |

Setelah `done`, lihat `result.status`:

| `status` | Yang dilakukan |
|---|---|
| `action_proposed` | Buka `/usulan/[proposalId]` |
| `no_action_needed` | Tampilkan `summary`: tidak ada yang perlu dipesan |
| `out_of_scope` | Tampilkan `summary`: pesan di luar urusan stok |

`summary` ditulis model. Tampilkan sebagai teks, jangan sebagai HTML. Angka uang dan jumlah diambil dari usulan dan pesanan, bukan dari `summary`.

### Tiga pemicu

| Kejadian | Isi permintaan |
|---|---|
| Tombol **Cek stok** | `{ "stream": true }` |
| Pemasok kehabisan stok | Tandai pesanan sebagai stok habis dulu, lalu kirim `sourceOrderId` dan `supplierMessage` |
| Harga naik | Simpan harga baru dulu, lalu kirim `priceSupplierId` |

Kuotanya 20 kali per usaha dalam 24 jam, 5 kali untuk akun yang belum berumur sehari. Matikan tombol selama agen berjalan supaya klik ganda tidak menghabiskan kuota.

## Cara memastikan sudah benar

Ikuti [briefing.md](briefing.md) dari akun baru. Hasilnya harus Pemasok B Rp717.000 dengan sisa 0, dan Pemasok A Rp1.080.000 dengan 12.000 ml terbuang. Lalu periksa juga:

- Data tetap ada setelah halaman dimuat ulang.
- `/stok` di jendela penyamaran mengarah ke `/masuk`.
- Akun kedua tidak melihat data akun pertama.
- Tidak ada lagi `mock-store` di `src/`.
