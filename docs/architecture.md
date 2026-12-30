# Arsitektur Restoka

Dokumen ini menjelaskan struktur folder, alur data, skema basis data, keamanan, dan logika bisnis utama di repositori Restoka.

## Ringkasan Proyek

**Restoka** adalah aplikasi web manajemen stok bahan dan pengadaan untuk semua jenis usaha berbasis **Next.js (App Router)**, **PostgreSQL (Neon)**, dan **AI Agent (DeepSeek melalui `@ai-sdk/deepseek`)**. Ketika stok bahan menipis, pemasok kehabisan stok, atau harga naik, agen AI menganalisis opsi berdasarkan data yang dihitung backend (bukan angka dari LLM), lalu membuat usulan (`proposal`) dan draf pesanan pembelian (`purchase_order`) yang tetap harus disetujui dan dikirim oleh pemilik usaha.

## Stack Teknologi

- **Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Package Manager & Test Runner**: Bun (`bun@1.4.5`)
- **Database**: PostgreSQL (Neon serverless via `pg` connection pool di `src/lib/db.ts`, konfigurasi branch di `neon.ts`)
- **Autentikasi**: `better-auth` (email/password dengan verifikasi OTP 6 digit + Google OAuth tanpa *implicit account linking*)
- **Email**: Resend HTTP API (`src/lib/mail.ts`, fallback ke memori saat dev/test tanpa `RESEND_API_KEY`)
- **Validasi**: `zod`
- **UI**: Tailwind CSS v4, `@base-ui/react`, `shadcn`, `lucide-react`, `motion`, `sonner`, `zustand`
- **AI**: `@ai-sdk/deepseek`

## Struktur Folder

```text
restoka/
├── db/
│   ├── schema.sql          # Skema 20 tabel (7 master, 13 data), indeks, dan trigger
│   └── schema.test.sql     # Tes aturan database
├── docs/
│   ├── agent.md            # Agen AI: konfigurasi, tool, hasil uji
│   ├── api.md              # Kontrak REST API dan fungsi tool untuk agen AI
│   ├── architecture.md     # Dokumen arsitektur ini
│   ├── briefing.md         # Panduan uji alur lengkap untuk juri
│   ├── design.md           # Design system v3, istilah, daftar layar
│   ├── development.md      # Menyiapkan, menguji, dan merilis
│   ├── email-setup.md      # Panduan setup Resend untuk OTP email
│   ├── frontend-integration.md # Menyambungkan frontend ke API
│   └── roadmap.md          # Sisa pekerjaan dan keputusan
├── public/                 # Aset statis SVG
├── src/
│   ├── app/
│   │   ├── api/            # Route handlers REST API
│   │   │   ├── agent/
│   │   │   ├── agent-logs/
│   │   │   ├── auth/[...all]/
│   │   │   ├── cafe/
│   │   │   ├── health/
│   │   │   ├── ingredients/
│   │   │   ├── menu-items/
│   │   │   ├── proposals/
│   │   │   ├── purchase-orders/
│   │   │   │   └── [id]/{approve,out-of-stock,reject,send}/
│   │   │   ├── sales/
│   │   │   ├── sample-data/
│   │   │   └── suppliers/
│   │   │       └── [id]/prices/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx        # Halaman utama (saat ini masih template awal Next.js)
│   ├── components/
│   │   ├── kibo-ui/dropzone/
│   │   └── ui/             # Komponen UI (button, card, dialog, table, sidebar, dll.)
│   ├── hooks/
│   │   └── use-mobile.ts
│   └── lib/                # Logika bisnis, database, auth, dan helper + unit/integration test
│       ├── agent.ts        # Pembatasan kuota AI run & audit log tool call
│       ├── agent-runner.ts # Menjalankan model dan tool-nya
│       ├── api-error.ts    # Error class ApiError & helper cek duplikasi nama
│       ├── api.ts          # requireAccess (auth + RBAC), handle, parseId, readJson
│       ├── auth.ts         # Konfigurasi better-auth & emailOTP
│       ├── cafe-data.ts    # CRUD usaha, bahan, pemasok, harga, menu, resep, penjualan
│       ├── cafes.ts        # ensureCafe (pembuatan usaha otomatis saat akses pertama)
│       ├── sample-data.ts  # Data contoh untuk usaha yang masih kosong
│       ├── calculations.ts # Rumus murni stok, hari cukup, biaya, sisa terbuang, dampak menu
│       ├── code-limit.ts   # Batas kode OTP per alamat dan per hari
│       ├── db.ts           # Pool PostgreSQL & withTransaction
│       ├── mail.ts         # Pengiriman email via Resend API
│       ├── orders.ts       # Siklus hidup purchase order, optimistic locking, tautan WhatsApp
│       ├── proposals.ts    # Pembuatan & pembacaan proposal + opsi usulan
│       └── stock.ts        # Query stok, compareSuppliers, calculateMenuImpact
├── .env.example
├── neon.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```

## Skema Basis Data (`db/schema.sql`)

Basis data terdiri dari **20 tabel** (dijalankan setelah migrasi `better-auth` karena mereferensikan tabel `"user"` dan menambahkan kolom `role`).

### Tabel Master (7 tabel)

| Tabel | Fungsi |
|---|---|
| `master_uoms` | Satuan bahan: `ml`, `gram`, `pcs` |
| `master_categories` | Pengelompokan tipe & status (`proposal`, `proposal_option`, `actor`, `purchase_order`) |
| `master_types` | Tipe usulan (`out_of_stock`, `price_increase`, `low_stock`), opsi (`order`, `substitute`, `menu_change`), pelaku (`agent`, `owner`) |
| `master_statuses` | Status pesanan (`draft`, `approved`, `sent`, `out_of_stock`, `replaced`, `rejected`) |
| `master_menu` | Daftar halaman/modul untuk RBAC (`ingredients`, `proposals`, `purchase_orders`, `agent_logs`, `suppliers`, `menu_items`, `sales`) |
| `master_role` | Peran pengguna (saat ini `owner`) |
| `master_access` | Matriks izin (`can_view`, `can_create`, `can_update`, `can_delete`, `can_approve`) per peran dan modul |

### Tabel Data (13 tabel)

- `cafes` — Satu usaha per pengguna (`user_id` unik), dibuat otomatis dengan nama `"Usaha Saya"` pada request pertama.
- `ingredients` & `ingredient_substitutes` — Stok bahan, `lead_time_days`, `shelf_life_days`, dan rasio bahan pengganti.
- `suppliers` & `supplier_prices` — Nomor WhatsApp (format `62...`), ongkir, dan **riwayat harga** (bersifat *append-only*).
- `menu_items`, `recipe_items`, `daily_sales` — Produk yang dijual, isi per produk, dan penjualan harian.
- `proposals` & `proposal_options` — Usulan agen dan snapshot angka perhitungan backend (`order_qty`, `expected_waste_qty`, `total_cost`).
- `purchase_orders` & `purchase_order_items` — Pesanan pembelian dengan `version` dan snapshot harga saat dibuat.
- `agent_logs` — Jejak audit seluruh aktivitas agen AI maupun pemilik usaha.

### Trigger & Aturan Integritas Database

- `supplier_prices_no_update`: Mencegah `UPDATE` pada `supplier_prices` (harga baru harus `INSERT` baris baru).
- `purchase_orders_insert`: Memastikan pesanan baru selalu berstatus `draft`, `version = 1`, dan belum memiliki `approved_by`/`approved_at`/`sent_at`.
- `purchase_orders_update`:
  - Perubahan konten atau `version` hanya diizinkan pada status `draft` atau `approved`, dan otomatis mengembalikan status ke `draft` sambil menaikkan `version`.
  - Perpindahan status dibatasi secara ketat:
    `draft → approved | rejected`, `approved → rejected | sent`, `sent → out_of_stock`, `out_of_stock → replaced`.
  - Transisi ke `approved` mewajibkan `approved_by` dan minimal 1 item.
- `purchase_order_items_change`: Menambah/mengubah/menghapus item otomatis menaikkan `version` pada pesanan induk sehingga memicu validasi `check_order_update`.

## Alur Bisnis & Rumus Utama (`src/lib/calculations.ts`)

- **Pemakaian harian (`dailyUsage`)**: Rata-rata dari data penjualan hingga 14 hari terakhir sebelum tanggal penjualan terbaru. Jika tidak ada data, bernilai `null`.
- **Sisa hari (`daysLeft`)**: `stockQty / dailyUsage`.
- **Status stok (`stockStatus`)**:
  - `critical` jika `daysLeft <= leadTimeDays + 1`
  - `low` jika `daysLeft <= 4`
  - `safe` jika `daysLeft > 4`
- **Jumlah pesanan (`orderPacks`)**: Menutup kebutuhan untuk `min(TARGET_DAYS=4, shelfLifeDays)` hari dari stok saat barang tiba (`stockOnArrival`), dibulatkan ke atas per pak dan minimal `minOrderPacks`.
- **Biaya efektif (`orderCost`)**: Menghitung sisa yang berpotensi basi (`wasteQty`) jika melebihi `shelfLifeDays`, lalu membagi `totalCost` (harga barang + ongkir) terhadap jumlah yang **terpakai** (`costPerUnit = totalCost / usableQty`).
- **Dampak perubahan harga (`servingCostChange`)**: Selisih harga per unit antara harga terbaru dan harga sebelumnya dikali `qtyPerServing` (dibulatkan ke rupiah utuh).

## Keamanan & Guardrails Agen AI

- **Isolasi tenant**: Semua query menggunakan `cafeId` dari sesi (`requireAccess`), tidak pernah dari request body atau output LLM.
- **Teks pemasok tidak dipercaya**: `supplier_message` disimpan dan ditampilkan sebagai teks biasa, bukan instruksi sistem.
- **LLM tidak menghitung angka**: Model hanya mengirim ID, tipe opsi, dan penjelasan; backend menghitung kuantitas, sisa terbuang, dan biaya.
- **Approval manusia**: Agen AI hanya bisa membuat `proposal` dan draf `purchase_order`; aksi `approve`, `reject`, `send`, dan `out_of_stock` hanya dapat dilakukan oleh pemilik usaha.
- **Optimistic locking**: Aksi pada pesanan pembelian wajib mengirim `version`; konflik menghasilkan HTTP `409 ORDER_CHANGED`.
- **Batas pemakaian AI (`startAgentRun`)**: Dibatasi `20` run per usaha (`5` untuk akun yang belum berumur sehari) dan `300` run total per 24 jam (HTTP `429 AGENT_LIMIT`), dilindungi `pg_advisory_xact_lock`.
- **Audit trail**: Setiap panggilan tool agen dibungkus `logTool` dan dicatat ke `agent_logs`.
- **Pengiriman WhatsApp**: Endpoint `POST /api/purchase-orders/[id]/send` hanya mengembalikan tautan `https://wa.me/...`; pemilik usaha yang menekan tombol kirim di WhatsApp.
