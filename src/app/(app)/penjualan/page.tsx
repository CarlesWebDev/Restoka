"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  useRestokaStore,
  formatNumber,
  formatRupiah,
  type DailySaleEntry,
} from "@/lib/mock-store";
import { Input } from "@/components/ui/input";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateID(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function PenjualanContent() {
  const searchParams = useSearchParams();
  const dailySales = useRestokaStore((s) => s.dailySales);
  const menuItems = useRestokaStore((s) => s.menuItems);
  const saveDailySales = useRestokaStore((s) => s.saveDailySales);

  const [savedBanner, setSavedBanner] = React.useState<{
    date: string;
    totalQty: number;
  } | null>(null);

  // 10c Modal state — auto-open if ?catat=1
  const [recordOpen, setRecordOpen] = React.useState(
    () => searchParams.get("catat") === "1"
  );
  const [selectedDate, setSelectedDate] = React.useState(getTodayISO);
  const [quantities, setQuantities] = React.useState<Record<string, string>>(
    () => {
      const today = getTodayISO();
      const existing = dailySales.find((rec) => rec.date === today);
      const next: Record<string, string> = {};
      for (const m of menuItems) {
        const matched = existing?.entries.find((e) => e.menuItemId === m.id);
        next[m.id] = matched ? String(matched.quantity) : "";
      }
      return next;
    }
  );
  const [formError, setFormError] = React.useState<string | null>(null);

  const menuMap = React.useMemo(() => {
    const map = new Map<string, { name: string; price: number }>();
    for (const m of menuItems) {
      map.set(m.id, { name: m.name, price: m.price });
    }
    return map;
  }, [menuItems]);

  function populateQuantitiesForDate(date: string) {
    const existing = dailySales.find((rec) => rec.date === date);
    const next: Record<string, string> = {};
    for (const m of menuItems) {
      const matched = existing?.entries.find((e) => e.menuItemId === m.id);
      next[m.id] = matched ? String(matched.quantity) : "";
    }
    setQuantities(next);
    setFormError(null);
  }

  function openRecordModal(date?: string) {
    const targetDate = date ?? getTodayISO();
    setSelectedDate(targetDate);
    populateQuantitiesForDate(targetDate);
    setRecordOpen(true);
  }

  function handleDateChange(nextDate: string) {
    setSelectedDate(nextDate);
    populateQuantitiesForDate(nextDate);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDate) {
      setFormError("Tanggal penjualan wajib dipilih.");
      return;
    }

    const entries: DailySaleEntry[] = [];
    for (const item of menuItems) {
      const raw = (quantities[item.id] ?? "").trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0) {
        setFormError(`Jumlah terjual untuk ${item.name} tidak valid.`);
        return;
      }
      if (num > 0) {
        entries.push({ menuItemId: item.id, quantity: Math.round(num) });
      }
    }

    if (entries.length === 0) {
      setFormError(
        "Masukkan minimal satu produk terjual dengan jumlah lebih dari 0."
      );
      return;
    }

    saveDailySales(selectedDate, entries);
    const totalQty = entries.reduce((sum, entry) => sum + entry.quantity, 0);
    setSavedBanner({ date: selectedDate, totalQty });
    setRecordOpen(false);
    toast.success("Penjualan tersimpan.");
  }

  return (
    <div className="space-y-4">
      {/* 10d Confirmation banner */}
      {savedBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]"
        >
          <span>
            ✓ Penjualan tersimpan — {formatDateID(savedBanner.date)} (
            {formatNumber(savedBanner.totalQty)} terjual). Pemakaian harian stok
            diperbarui.
          </span>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="shrink-0 text-[12px] font-semibold text-[#0F6B6F] hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold leading-tight text-[#102A2C]">
              Penjualan
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Jumlah produk terjual per hari, 14 hari terakhir.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openRecordModal()}
            className="inline-flex h-9 self-start sm:self-auto items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
          >
            Catat penjualan
          </button>
        </div>
      </section>

      {/* Main white rounded card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        {dailySales.length === 0 ? (
          /* 10b Empty state */
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Belum ada catatan penjualan
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Catat penjualan harian agar Restoka menghitung pemakaian bahan dan sisa hari stok secara otomatis.
            </p>
            <button
              type="button"
              onClick={() => openRecordModal()}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Catat penjualan
            </button>
          </div>
        ) : (
          /* 10a Table */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DCE4E3] bg-white text-[12px] font-semibold text-[#526465]">
                  <th className="py-3 pr-4 text-left font-semibold">Tanggal</th>
                  <th className="px-4 py-3 text-left font-semibold">Terjual</th>
                  <th className="px-4 py-3 text-left font-semibold">Omzet</th>
                  <th className="py-3 pl-4 text-right font-semibold">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4E3]">
                {dailySales.map((record) => {
                  const soldSummary = record.entries
                    .map((entry) => {
                      const meta = menuMap.get(entry.menuItemId);
                      return `${formatNumber(entry.quantity)} ${meta?.name ?? "Produk"}`;
                    })
                    .join(", ");

                  const dayRevenue = record.entries.reduce((sum, entry) => {
                    const meta = menuMap.get(entry.menuItemId);
                    return sum + entry.quantity * (meta?.price ?? 0);
                  }, 0);

                  return (
                    <tr
                      key={record.date}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C] tabular-nums">
                        {formatDateID(record.date)}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465]">
                        {soldSummary}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] font-normal text-[#102A2C] tabular-nums">
                        {formatRupiah(dayRevenue)}
                      </td>

                      <td className="py-3.5 pl-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => openRecordModal(record.date)}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
                        >
                          Ubah
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 10c Catat penjualan Dialog */}
      <Dialog open={recordOpen} onOpenChange={setRecordOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-lg rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                Catat penjualan
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Kalau tanggal ini sudah pernah dicatat, catatan lamanya diganti.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="penjualan-tanggal"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Tanggal
                </label>
                <Input
                  id="penjualan-tanggal"
                  type="date"
                  max={getTodayISO()}
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                  required
                />
                <p className="mt-1 text-[11px] text-[#526465]">
                  Tidak bisa memilih tanggal setelah hari ini.
                </p>
              </div>

              {menuItems.length === 0 ? (
                <div className="rounded-xl border border-[#DCE4E3] bg-[#F9FBFA] p-4 text-[12px] text-[#526465]">
                  Belum ada produk terdaftar.{" "}
                  <Link
                    href="/produk"
                    className="font-semibold text-[#0F6B6F] underline underline-offset-2"
                  >
                    Tambah produk terlebih dahulu
                  </Link>{" "}
                  sebelum mencatat penjualan.
                </div>
              ) : (
                <div className="max-h-72 space-y-3 overflow-y-auto pr-0.5">
                  {menuItems.map((item) => (
                    <div key={item.id}>
                      <label
                        htmlFor={`penjualan-item-${item.id}`}
                        className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                      >
                        {item.name} terjual
                      </label>
                      <Input
                        id={`penjualan-item-${item.id}`}
                        type="number"
                        min="0"
                        step="1"
                        value={quantities[item.id] ?? ""}
                        onChange={(e) => {
                          setQuantities((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }));
                          if (formError) setFormError(null);
                        }}
                        placeholder="0"
                        className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              )}

              {formError && (
                <p
                  role="alert"
                  className="text-[12px] font-medium text-[#A63817]"
                >
                  {formError}
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRecordOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={menuItems.length === 0}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] disabled:opacity-50"
              >
                Simpan penjualan
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PenjualanPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <PenjualanContent />
    </Suspense>
  );
}
