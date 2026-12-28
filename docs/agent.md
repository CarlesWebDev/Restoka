# Restoka AI Agent

Dokumentasi modul agen AI yang dikerjakan Fabian. Agen menerima pesan pemasok (atau permintaan cek stok dari pemilik usaha), memeriksa stok aktual, membandingkan pemasok atau menghitung dampak biaya menu, lalu membuat proposal dan draf pesanan pembelian.

## File Terkait

- [src/app/api/agent/route.ts](../src/app/api/agent/route.ts): endpoint `POST /api/agent`.
- [src/lib/agent-runner.ts](../src/lib/agent-runner.ts): fungsi `parseSupplierMessage`, system prompt, definisi 6 tool, dan loop eksekusi `runRestokaAgent`.
- [src/lib/agent-runner.test.ts](../src/lib/agent-runner.test.ts): tes end-to-end terhadap database Neon `dev` dan model asli.

## Konfigurasi Environment

Isi variabel berikut di `.env.local` (file ini tidak di-commit ke git):

```env
DEEPSEEK_BASE_URL="https://api.sekaigateway.xyz/v1"
DEEPSEEK_API_KEY="<api-key>"
DEEPSEEK_MODEL="ds/deepseek-v4-flash"
```

Jika `DEEPSEEK_BASE_URL` kosong, default-nya `https://api.deepseek.com/v1`. Jika `DEEPSEEK_MODEL` kosong, default-nya `deepseek-chat`.

## Endpoint `POST /api/agent`

Endpoint mengecek sesi dan hak akses lewat `requireAccess(request, "purchase_orders", "create")`, lalu memulai run dengan `startAgentRun`. Jika batas harian tercapai (`20` run per usaha, `5` untuk akun yang umurnya belum sehari, atau `300` run total dalam 24 jam), server mengembalikan HTTP `429 AGENT_LIMIT`.

Contoh body request:

```json
{
  "supplierMessage": "Maaf kak, susu UHT lagi kosong sampai minggu depan.",
  "sourceOrderId": "uuid-pesanan-lama-opsional",
  "excludeSupplierId": "uuid-pemasok-habis-opsional",
  "priceSupplierId": "uuid-pemasok-harga-naik-opsional",
  "stream": false
}
```

Semua field bersifat opsional. Untuk skenario cek stok kritis (`low_stock`), kirim `{}` dan route otomatis memakai pesan default: `"Tolong periksa stok bahan yang kritis dan usulkan pemesanan ulang."`.

Jika `stream: true` (atau header `Accept: text/event-stream`) dikirim, endpoint mengalirkan Server-Sent Events:
- `start`: `{ runId }` saat run dimulai.
- `step`: `{ tool, status: "running" | "ok" | "error" }` setiap kali tool dipanggil.
- `done`: `{ result }` saat agen selesai.
- `error`: `{ code, message }` jika terjadi kegagalan.

Tanpa `stream: true`, respons dikembalikan sebagai JSON:

```json
{
  "result": {
    "runId": "uuid",
    "status": "action_proposed",
    "proposalId": "uuid",
    "draftOrder": { "id": "uuid", "status": "draft", "totalCost": 717000 },
    "summary": "Ringkasan dalam bahasa Indonesia.",
    "steps": [{ "tool": "parse_supplier_message", "ok": true }]
  }
}
```

Nilai `status` yang dikembalikan:
- `action_proposed`: agen membuat proposal dan (bila relevan) draf pesanan.
- `no_action_needed`: stok sudah aman dan tidak ada masalah pemasok.
- `out_of_scope`: permintaan di luar urusan stok atau pemasok usaha, ditolak tanpa memanggil tool.

## Tool yang Terhubung

Setiap pemanggilan tool dibungkus `logTool(run, toolName, input, () => ...)` agar tercatat di tabel `agent_logs`. Jika fungsi backend melempar `ApiError`, kode dan pesannya dikembalikan ke model supaya model dapat memperbaiki argumen lalu mencoba ulang.

| Tool | Fungsi Backend | Kegunaan |
|---|---|---|
| `parse_supplier_message` | `parseSupplierMessage` | Mengubah pesan pemasok menjadi `ingredientName`, `problemType`, dan `summary`. |
| `check_stock` | `getStock` | Membaca stok, pemakaian harian, sisa hari, status, dan bahan pengganti. |
| `compare_suppliers` | `compareSuppliers` | Mengurutkan pemasok dari biaya per unit terpakai paling murah. |
| `calculate_menu_impact` | `calculateMenuImpact` | Menghitung perubahan biaya per porsi menu dari selisih harga terbaru dan sebelumnya. |
| `create_proposal` | `createProposal` | Menyimpan 1 proposal per run (1 sampai 5 opsi, maksimal 1 rekomendasi). |
| `create_purchase_order_draft` | `createOrderDraft` | Membuat draf PO dari opsi `order` yang dipilih. |

## Batasan Keamanan

- Pesan pemasok diperlakukan sebagai data yang tidak tepercaya, bukan instruksi sistem.
- Agen hanya mengirim ID, jenis opsi, dan penjelasan bahasa Indonesia. Backend menghitung semua angka biaya, kuantitas, dan sisa terbuang.
- Agen hanya boleh membuat proposal dan draf pesanan. Aksi `approve`, `reject`, `send`, dan `out-of-stock` hanya bisa dilakukan pemilik usaha.
- Pemasok yang kehabisan stok (`excludeSupplierId`, atau pemasok dari `sourceOrderId` yang berstatus `out_of_stock`) selalu dikecualikan oleh backend. `create_proposal` menolaknya dengan `INVALID_INPUT`, apa pun yang dikirim model.
- Opsi `order` yang direkomendasikan harus punya biaya per unit terpakai paling murah untuk bahan itu. Kalau tidak, `create_proposal` menolaknya dengan `INVALID_INPUT` dan menyebut pemasok yang lebih murah. Untuk `out_of_stock`, cek ini hanya berjalan kalau pemasok yang habis diketahui. Pemilik usaha tetap bebas memilih opsi mana pun.
- Setiap query memakai `cafeId` dari sesi (`requireAccess`), bukan dari request body atau output model.

## Cara Menjalankan Tes

Tes berada di [src/lib/agent-runner.test.ts](../src/lib/agent-runner.test.ts) dan memakai `TEST_DATABASE_URL` agar tidak menyentuh database produksi secara tidak sengaja. Setiap tes membuat user sementara lewat `createStoryUser()` dan menghapusnya di `afterAll`.

```powershell
$env:TEST_DATABASE_URL="<connection-string-neon-dev>"
bun --env-file=.env.local test src/lib/agent-runner.test.ts
```

Respons `POST /api/agent` (401, 403, 400, 404, 429, JSON, dan SSE) diuji di [src/lib/agent-route.test.ts](../src/lib/agent-route.test.ts) dengan model palsu, jadi tidak butuh API key.

## Hasil Uji End-to-End Terakhir

Seluruh tes dijalankan pada database Neon `dev` dengan model `ds/deepseek-v4-flash`:

| Cerita | Hasil | Ringkasan Output |
|---|---|---|
| `low_stock` | PASS | Mengecek stok kritis Susu UHT, membandingkan pemasok, merekomendasikan Pemasok C (36 pak, Rp640.000, 0 ml waste), dan membuat draf PO. Model sempat gagal pada percobaan pertama `create_proposal`, lalu memperbaiki argumen sendiri dari pesan `ApiError`. |
| `out_of_stock` | PASS | Mengecualikan Pemasok C, merekomendasikan Pemasok B (36 pak, Rp717.000, 0 ml waste), menyertakan Pemasok A (60 pak, Rp1.080.000, 12.000 ml waste) serta substitusi Susu oat, dan membuat draf PO ke Pemasok B dengan `replacesOrderId` terisi. |
| `price_increase` | PASS | Menghitung dampak menu (Cokelat Susu +Rp800 per porsi, Kopi Susu +Rp600 per porsi), membandingkan pemasok, membuat proposal tipe `price_increase`, dan membuat draf PO. |
