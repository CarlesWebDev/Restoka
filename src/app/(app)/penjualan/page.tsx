"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatNumber,
  formatRupiah,
  formatShortDate,
  notifyShellRefresh,
  type ApiDailySale,
  type ApiMenuItem,
} from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GroupedDailySale {
  date: string;
  entries: { menuItemId: string; servings: number }[];
}

function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildQuantitiesForDate(
  date: string,
  salesList: ApiDailySale[],
  items: ApiMenuItem[]
): Record<string, string> {
  const byMenuId = new Map<string, number>();
  for (const row of salesList) {
    if (row.date === date) {
      byMenuId.set(row.menuItemId, row.servings);
    }
  }
  const next: Record<string, string> = {};
  for (const m of items) {
    const qty = byMenuId.get(m.id);
    next[m.id] = qty !== undefined ? String(qty) : "";
  }
  return next;
}

function PenjualanContent() {
  const searchParams = useSearchParams();

  const [sales, setSales] = React.useState<ApiDailySale[]>([]);
  const [menuItems, setMenuItems] = React.useState<ApiMenuItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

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
    {}
  );
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const initialCatatOpenRef = React.useRef(searchParams.get("catat") === "1");

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([api.getSales(), api.getMenuItems()])
      .then(([loadedSales, loadedMenu]) => {
        if (!cancelled) {
          setSales(loadedSales);
          setMenuItems(loadedMenu);
          if (initialCatatOpenRef.current) {
            initialCatatOpenRef.current = false;
            setQuantities(
              buildQuantitiesForDate(getTodayISO(), loadedSales, loadedMenu)
            );
          }
          setLoadError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal memuat data penjualan. Silakan coba lagi."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const menuMap = React.useMemo(() => {
    const map = new Map<string, { name: string; price: number }>();
    for (const m of menuItems) {
      map.set(m.id, { name: m.name, price: m.price });
    }
    return map;
  }, [menuItems]);

  const groupedSales = React.useMemo<GroupedDailySale[]>(() => {
    const byDate = new Map<string, { menuItemId: string; servings: number }[]>();
    for (const row of sales) {
      if (row.servings <= 0) continue;
      const list = byDate.get(row.date) ?? [];
      list.push({ menuItemId: row.menuItemId, servings: row.servings });
      byDate.set(row.date, list);
    }
    return Array.from(byDate.entries())
      .map(([date, entries]) => ({ date, entries }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [sales]);

  function handleRetry() {
    setLoading(true);
    setLoadError(null);
    setReloadTick((n) => n + 1);
  }

  function openRecordModal(date?: string) {
    const targetDate = date ?? getTodayISO();
    setSelectedDate(targetDate);
    setQuantities(buildQuantitiesForDate(targetDate, sales, menuItems));
    setFormError(null);
    setRecordOpen(true);
  }

  function handleDateChange(nextDate: string) {
    setSelectedDate(nextDate);
    setQuantities(buildQuantitiesForDate(nextDate, sales, menuItems));
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    if (!selectedDate) {
      setFormError("Tanggal penjualan wajib dipilih.");
      return;
    }

    const entries: { menuItemId: string; servings: number }[] = [];
    for (const item of menuItems) {
      const raw = (quantities[item.id] ?? "").trim();
      if (!raw) continue;
      const num = Number(raw);
      if (Number.isNaN(num) || num < 0) {
        setFormError(`Jumlah terjual untuk ${item.name} tidak valid.`);
        return;
      }
      if (num > 0) {
        entries.push({ menuItemId: item.id, servings: Math.round(num) });
      }
    }

    if (entries.length === 0) {
      setFormError(
        "Masukkan minimal satu produk terjual dengan jumlah lebih dari 0."
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      await api.saveSales({ date: selectedDate, sales: entries });
      const freshSales = await api.getSales();
      setSales(freshSales);
      notifyShellRefresh();
      const totalQty = entries.reduce((sum, entry) => sum + entry.servings, 0);
      setSavedBanner({ date: selectedDate, totalQty });
      setRecordOpen(false);
      toast.success("Penjualan tersimpan.");
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        (err.status === 400 || err.code === "INVALID_INPUT")
      ) {
        setFormError(err.message);
      } else {
        setFormError(
          err instanceof Error
            ? err.message
            : "Gagal menyimpan penjualan. Silakan coba lagi."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <TablePageSkeleton />;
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
            ✓ Penjualan tersimpan — {formatShortDate(savedBanner.date)} (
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
            className="inline-flex h-9 self-start items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] sm:self-auto"
          >
            Catat penjualan
          </button>
        </div>
      </section>

      {/* Main white rounded card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        {loadError ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Gagal memuat data penjualan
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              {loadError}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Coba lagi
            </button>
          </div>
        ) : groupedSales.length === 0 ? (
          /* 10b Empty state */
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Belum ada catatan penjualan
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Catat penjualan harian agar Restoka menghitung pemakaian bahan dan
              sisa hari stok secara otomatis.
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
                {groupedSales.map((record) => {
                  const soldSummary = record.entries
                    .map((entry) => {
                      const meta = menuMap.get(entry.menuItemId);
                      return `${formatNumber(entry.servings)} ${meta?.name ?? "Produk"}`;
                    })
                    .join(", ");

                  const dayRevenue = record.entries.reduce((sum, entry) => {
                    const meta = menuMap.get(entry.menuItemId);
                    return sum + entry.servings * (meta?.price ?? 0);
                  }, 0);

                  return (
                    <tr
                      key={record.date}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C] tabular-nums">
                        {formatShortDate(record.date)}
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
      <Dialog
        open={recordOpen}
        onOpenChange={(open) => {
          if (!submitting) setRecordOpen(open);
        }}
      >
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
                disabled={submitting}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={menuItems.length === 0 || submitting}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] disabled:opacity-50"
              >
                {submitting ? "Menyimpan..." : "Simpan penjualan"}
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
