import type {
  GmailAlert,
  GoogleIntegrationState,
  SheetImportRow,
} from "@/lib/mock-store";

function pastDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export const MOCK_AVAILABLE_SPREADSHEETS: string[] = [
  "Penjualan Harian Usaha 2026",
  "Rekap Kasir Bulanan",
  "Catatan Stok Gudang",
];

export const MOCK_GMAIL_ALERT: GmailAlert = {
  id: "gmail-alert-1",
  from: "admin@pemasokc.id",
  subject: "Pemberitahuan stok Susu UHT 1L kosong sementara",
  snippet:
    "Halo kak, mohon maaf pengiriman Susu UHT 1L tertunda karena stok gudang kosong hingga minggu depan.",
  receivedAt: "Hari ini, 09:05",
  supplierName: "Pemasok C",
  dismissed: false,
};

export function createInitialGoogleState(): GoogleIntegrationState {
  const d1 = pastDateISO(1);
  const d2 = pastDateISO(2);

  const sheetRows: SheetImportRow[] = [
    {
      rowNumber: 2,
      date: d2,
      itemName: "Kopi Susu",
      quantity: 62,
      status: "valid",
    },
    {
      rowNumber: 3,
      date: d1,
      itemName: "Kopi Susu",
      quantity: 58,
      status: "valid",
    },
    {
      rowNumber: 4,
      date: d1,
      itemName: "Matcha Latte",
      quantity: "enam puluh",
      status: "error",
      errorMessage: "Menu belum terdaftar dan jumlah harus berupa angka.",
    },
  ];

  return {
    status: "disconnected",
    spreadsheetName: MOCK_AVAILABLE_SPREADSHEETS[0],
    availableSpreadsheets: [...MOCK_AVAILABLE_SPREADSHEETS],
    sheetRows,
    gmailAlert: { ...MOCK_GMAIL_ALERT },
  };
}
