"use client";
// shortcut: client-side UI simulation until Google OAuth/Sheets/Gmail backend APIs are added

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";
import { toast } from "sonner";
import { useRestokaStore } from "@/lib/mock-store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function IntegrasiGooglePage() {
  const router = useRouter();

  const googleIntegration = useRestokaStore((s) => s.googleIntegration);
  const purchaseOrders = useRestokaStore((s) => s.purchaseOrders);
  const suppliers = useRestokaStore((s) => s.suppliers);
  const connectGoogle = useRestokaStore((s) => s.connectGoogle);
  const selectSpreadsheet = useRestokaStore((s) => s.selectSpreadsheet);
  const disconnectGoogle = useRestokaStore((s) => s.disconnectGoogle);
  const importSalesFromSheet = useRestokaStore((s) => s.importSalesFromSheet);
  const dismissGmailAlert = useRestokaStore((s) => s.dismissGmailAlert);
  const createReplacementProposal = useRestokaStore(
    (s) => s.createReplacementProposal
  );
  const runAgentCheck = useRestokaStore((s) => s.runAgentCheck);

  const [sheetModalOpen, setSheetModalOpen] = React.useState(false);
  const [disconnectModalOpen, setDisconnectModalOpen] = React.useState(false);
  const [selectedSheet, setSelectedSheet] = React.useState(
    googleIntegration.spreadsheetName
  );
  const [hasImported, setHasImported] = React.useState(false);

  const validRows = googleIntegration.sheetRows.filter(
    (r) => r.status === "valid"
  );
  const errorRows = googleIntegration.sheetRows.filter(
    (r) => r.status === "error"
  );

  function handleOpenConnectFlow() {
    setSelectedSheet(googleIntegration.spreadsheetName);
    setSheetModalOpen(true);
  }

  function handleConfirmSheetSelection(event: React.FormEvent) {
    event.preventDefault();
    if (googleIntegration.status !== "connected") {
      connectGoogle("pemilik@usaha.id");
    }
    selectSpreadsheet(selectedSheet);
    setSheetModalOpen(false);
    toast.success(`Terhubung ke spreadsheet "${selectedSheet}".`);
  }

  function handleConfirmDisconnect() {
    disconnectGoogle();
    setDisconnectModalOpen(false);
    setHasImported(false);
    toast.info("Integrasi Google diputus.");
  }

  function handleImportValidRows() {
    const result = importSalesFromSheet();
    setHasImported(true);
    toast.success(`${result.importedCount} baris penjualan berhasil diimpor.`, {
      description:
        result.skippedCount > 0
          ? `${result.skippedCount} baris bermasalah dilewati agar data tetap akurat.`
          : undefined,
    });
  }

  function handleAnalyzeGmailAlert() {
    const alert = googleIntegration.gmailAlert;
    if (!alert) return;

    const targetOrder =
      purchaseOrders.find(
        (po) =>
          po.supplierName.toLowerCase() === alert.supplierName.toLowerCase()
      ) ?? purchaseOrders[0];

    const created = targetOrder
      ? createReplacementProposal(targetOrder.id, alert.snippet)
      : runAgentCheck();

    if (created) {
      toast.success("Email pemasok dianalisis. Usulan pengganti siap.");
      router.push(`/usulan/${created.id}`);
    } else {
      router.push("/usulan");
    }
  }

  const isConnected = googleIntegration.status === "connected";
  const isDenied = googleIntegration.status === "denied";

  return (
    <div className="flex flex-col gap-5">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
              Integrasi Google
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              {isConnected
                ? `Terhubung sebagai ${googleIntegration.accountEmail ?? "pemilik@usaha.id"}`
                : "Opsional. Restoka tetap bisa dipakai tanpa ini."}
            </p>
          </div>

          {isConnected ? (
            <button
              type="button"
              onClick={() => setDisconnectModalOpen(true)}
              className="inline-flex h-9 w-fit shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
            >
              Putuskan Google
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenConnectFlow}
              className="inline-flex h-9 w-fit shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Hubungkan Google
            </button>
          )}
        </div>
      </section>

      {/* 15b Permission denied banner */}
      {isDenied && (
        <section
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-[#FDECE7] px-5 py-4 text-[#A63817]"
        >
          <div>
            <p className="text-[13px] font-semibold">
              Izin akses Google ditolak
            </p>
            <p className="mt-0.5 text-[12px]">
              Restoka membutuhkan izin baca untuk Google Sheets dan Gmail agar
              bisa mengimpor penjualan dan memantau balasan pemasok.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenConnectFlow}
            className="inline-flex h-8 w-fit shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
          >
            Coba hubungkan lagi
          </button>
        </section>
      )}

      {/* 2 equal white cards side-by-side (Google Sheets & Gmail) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCE4E3] bg-white p-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Google Sheets
              </h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                  isConnected
                    ? "bg-[#DCEAE8] text-[#0F6B6F]"
                    : "bg-[#EEF2F2] text-[#526465]"
                )}
              >
                {isConnected ? "Aktif" : "Belum terhubung"}
              </span>
            </div>
            <p className="mt-2 text-[13px] text-[#526465]">
              Mengambil penjualan harian dari spreadsheet Anda.
            </p>
            <p className="mt-1.5 text-[12px] text-[#7A8B8C] tabular-nums">
              {isConnected
                ? `${googleIntegration.spreadsheetName}, diperbarui 10 menit lalu`
                : "Izin: membaca spreadsheet yang Anda pilih"}
            </p>
          </div>

          {isConnected && (
            <div>
              <button
                type="button"
                onClick={handleOpenConnectFlow}
                className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
              >
                Ganti spreadsheet
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCE4E3] bg-white p-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Gmail
              </h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                  isConnected
                    ? "bg-[#DCEAE8] text-[#0F6B6F]"
                    : "bg-[#EEF2F2] text-[#526465]"
                )}
              >
                {isConnected ? "Aktif" : "Belum terhubung"}
              </span>
            </div>
            <p className="mt-2 text-[13px] text-[#526465]">
              Menemukan balasan pemasok tentang stok kosong atau harga baru.
            </p>
            <p className="mt-1.5 text-[12px] text-[#7A8B8C]">
              {isConnected
                ? `Memantau email dari ${suppliers.length} pemasok`
                : "Izin: membaca email, tanpa mengirim"}
            </p>
          </div>
        </div>
      </section>

      {/* 15f/15g Sheets import & 15h Gmail alert when connected */}
      {isConnected && (
        <>
          <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#102A2C]">
                  Penjualan dari Google Sheets
                </h2>
                <p className="mt-0.5 text-[13px] text-[#526465]">
                  Pratinjau baris dari {googleIntegration.spreadsheetName}{" "}
                  sebelum masuk ke catatan penjualan.
                </p>
              </div>

              <button
                type="button"
                onClick={handleImportValidRows}
                className="inline-flex h-9 w-fit shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
              >
                {hasImported
                  ? `Impor ulang (${validRows.length} baris valid)`
                  : `Impor baris valid (${validRows.length})`}
              </button>
            </div>

            {errorRows.length > 0 && (
              <div className="mt-4 rounded-xl bg-[#FDECE7] px-4 py-3 text-[12px] text-[#A63817]">
                <span className="font-semibold">
                  {errorRows.length} baris bermasalah ditemukan.
                </span>{" "}
                Baris yang belum valid akan dilewati saat impor agar perhitungan
                pemakaian stok tetap akurat.
              </div>
            )}

            <div className="mt-4 overflow-x-auto">
              <Table>
                <TableHeader className="bg-white">
                  <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                    <TableHead className="pl-0 text-left text-[12px] font-semibold text-[#526465]">
                      Baris
                    </TableHead>
                    <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                      Tanggal
                    </TableHead>
                    <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                      Produk
                    </TableHead>
                    <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                      Jumlah
                    </TableHead>
                    <TableHead className="pr-0 text-left text-[12px] font-semibold text-[#526465]">
                      Status
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {googleIntegration.sheetRows.map((row) => {
                    const isError = row.status === "error";
                    return (
                      <TableRow
                        key={row.rowNumber}
                        className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                      >
                        <TableCell className="pl-0 py-3.5 text-left text-[13px] text-[#526465] tabular-nums">
                          #{row.rowNumber}
                        </TableCell>
                        <TableCell className="py-3.5 text-left text-[13px] text-[#102A2C] tabular-nums">
                          {row.date}
                        </TableCell>
                        <TableCell className="py-3.5 text-left text-[13px] font-medium text-[#102A2C]">
                          {row.itemName}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "py-3.5 text-left text-[13px] font-semibold tabular-nums",
                            isError ? "text-[#A63817]" : "text-[#102A2C]"
                          )}
                        >
                          {row.quantity}
                        </TableCell>
                        <TableCell className="pr-0 py-3.5 text-left">
                          {isError ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center rounded-md bg-[#FDECE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#A63817]">
                                Baris bermasalah
                              </span>
                              {row.errorMessage && (
                                <p className="text-[12px] text-[#A63817]">
                                  {row.errorMessage}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center rounded-md bg-[#DCEAE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F6B6F]">
                              Siap diimpor
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>

          {/* 15h Gmail alert */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
            <h2 className="text-[15px] font-semibold text-[#102A2C]">
              Balasan pemasok di Gmail
            </h2>

            {googleIntegration.gmailAlert &&
            !googleIntegration.gmailAlert.dismissed ? (
              <div className="mt-4 rounded-xl bg-[#F7FAFA] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-semibold text-[#102A2C]">
                      {googleIntegration.gmailAlert.supplierName}{" "}
                      <span className="font-normal text-[#526465]">
                        ({googleIntegration.gmailAlert.from})
                      </span>
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#526465]">
                      {googleIntegration.gmailAlert.subject}
                    </p>
                  </div>
                  <span className="text-[12px] text-[#526465] tabular-nums">
                    {googleIntegration.gmailAlert.receivedAt}
                  </span>
                </div>

                <p className="rounded-lg bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#102A2C]">
                  {googleIntegration.gmailAlert.snippet}
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleAnalyzeGmailAlert}
                    className="inline-flex h-8 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
                  >
                    Analisis di Usulan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      dismissGmailAlert();
                      toast.info("Pemberitahuan email diabaikan.");
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-[#526465]">
                Tidak ada email baru dari pemasok yang memerlukan tindakan saat
                ini.
              </p>
            )}
          </section>
        </>
      )}

      {/* 15c Modal: Pilih spreadsheet */}
      <Dialog open={sheetModalOpen} onOpenChange={setSheetModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleConfirmSheetSelection}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
                Pilih spreadsheet
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Pilih file Google Sheets yang berisi catatan penjualan harian
                usaha Anda.
              </DialogDescription>
            </DialogHeader>

            <div
              role="radiogroup"
              aria-label="Daftar spreadsheet"
              className="py-4 space-y-2.5"
            >
              {googleIntegration.availableSpreadsheets.map((sheetName) => {
                const active = selectedSheet === sheetName;
                return (
                  <button
                    key={sheetName}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedSheet(sheetName)}
                    className={cn(
                      "w-full flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors",
                      active
                        ? "border-[#0F6B6F] bg-white ring-1 ring-[#0F6B6F]"
                        : "border-[#DCE4E3] bg-white hover:bg-[#F7FAFA]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded-full border",
                        active
                          ? "border-[#0F6B6F] bg-white"
                          : "border-[#C2CECD] bg-white"
                      )}
                    >
                      {active && (
                        <span className="size-2 rounded-full bg-[#0F6B6F]" />
                      )}
                    </span>
                    <span className="text-[13px] font-medium text-[#102A2C] truncate">
                      {sheetName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSheetModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
              >
                Hubungkan spreadsheet
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 15e Modal: Putuskan Google */}
      <Dialog open={disconnectModalOpen} onOpenChange={setDisconnectModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
              Putuskan integrasi Google?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#526465]">
              Restoka akan berhenti membaca Google Sheets dan Gmail Anda. Data
              penjualan dan pesanan yang sudah tersimpan di Restoka tidak akan
              terhapus.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setDisconnectModalOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDisconnect}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#A63817] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#8E2F13]"
            >
              Putuskan Google
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
