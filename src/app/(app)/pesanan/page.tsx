"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "cn";
import {
  api,
  ApiClientError,
  formatRupiah,
  type ApiOrderStatus,
  type ApiPurchaseOrder,
} from "@/lib/api-client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";

type StatusFilter = "all" | ApiOrderStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "draft", label: "Draf" },
  { value: "approved", label: "Disetujui" },
  { value: "sent", label: "Terkirim" },
  { value: "out_of_stock", label: "Stok habis" },
  { value: "replaced", label: "Diganti" },
  { value: "rejected", label: "Ditolak" },
];

function getStatusBadge(status: ApiOrderStatus) {
  switch (status) {
    case "draft":
      return {
        label: "Draf",
        className: "bg-[#EEF2F2] text-[#526465]",
      };
    case "approved":
      return {
        label: "Disetujui",
        className: "bg-[#DCEAE8] text-[#0F6B6F]",
      };
    case "sent":
      return {
        label: "Terkirim",
        className: "bg-[#0F6B6F] text-white",
      };
    case "out_of_stock":
      return {
        label: "Stok habis",
        className: "bg-[#FDECE7] text-[#A63817]",
      };
    case "replaced":
      return {
        label: "Diganti",
        className: "bg-[#EEF2F2] text-[#526465]",
      };
    case "rejected":
      return {
        label: "Ditolak",
        className: "bg-[#FDECE7] text-[#A63817]",
      };
  }
}

function formatOrderItemsSummary(order: ApiPurchaseOrder): string {
  if (order.items.length === 0) return "—";
  return order.items
    .map((item) => `${item.name}, ${item.packs} pak`)
    .join(" · ");
}

export default function PesananPage() {
  const [orders, setOrders] = React.useState<ApiPurchaseOrder[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");

  const fetchOrders = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.getOrders();
      setOrders(data);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat daftar pesanan."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const data = await api.getOrders();
        if (!cancelled) {
          setOrders(data);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar pesanan."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredOrders = React.useMemo(() => {
    if (statusFilter === "all") return orders;
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  if (isLoading) {
    return <TablePageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
          Pesanan
        </h1>
        <p className="mt-1 text-[13px] text-[#526465]">
          Draf dibuat dari usulan. Anda yang menyetujui dan mengirimnya.
        </p>

        {orders.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter status pesanan"
            className="mt-4 flex flex-wrap items-center gap-2"
          >
            {STATUS_FILTERS.map((filter) => {
              const isActive = statusFilter === filter.value;
              const count =
                filter.value === "all"
                  ? orders.length
                  : orders.filter((o) => o.status === filter.value).length;

              if (filter.value !== "all" && count === 0) return null;

              return (
                <button
                  key={filter.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setStatusFilter(filter.value)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium transition-colors",
                    isActive
                      ? "bg-[#0F6B6F] text-white"
                      : "bg-[#EEF2F2] text-[#526465] hover:bg-[#E2E8E8] hover:text-[#102A2C]"
                  )}
                >
                  <span>{filter.label}</span>
                  <span
                    className={cn(
                      "tabular-nums text-[11px]",
                      isActive ? "text-white/80" : "text-[#526465]"
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Error state */}
      {loadError && (
        <section className="rounded-2xl border border-[#F4C9BC] bg-white px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[#A63817]">
            Gagal memuat daftar pesanan
          </p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#526465]">
            {loadError}
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void fetchOrders()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Muat ulang
            </button>
          </div>
        </section>
      )}

      {/* 12b Empty state */}
      {!loadError && orders.length === 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-10 text-center">
          <h2 className="text-[16px] font-semibold text-[#102A2C]">
            Belum ada pesanan
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#526465]">
            Jalankan pemeriksaan stok di Usulan agar Restoka menyiapkan draf
            pesanan pertama untuk usaha Anda.
          </p>
          <div className="mt-5 flex justify-center">
            <Link
              href="/usulan"
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Buka Usulan
            </Link>
          </div>
        </section>
      )}

      {/* 12a Orders table */}
      {!loadError && orders.length > 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
          {filteredOrders.length === 0 ? (
            <div className="py-6 text-center text-[13px] text-[#526465]">
              Tidak ada pesanan dengan status ini.
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader className="bg-white">
                    <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                      <TableHead className="pl-0 text-left text-[12px] font-semibold text-[#526465]">
                        Pemasok
                      </TableHead>
                      <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                        Barang
                      </TableHead>
                      <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                        Total
                      </TableHead>
                      <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                        Status
                      </TableHead>
                      <TableHead className="pr-0 text-right text-[12px] font-semibold text-[#526465]">
                        Detail
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const badge = getStatusBadge(order.status);
                      return (
                        <TableRow
                          key={order.id}
                          className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                        >
                          <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] whitespace-nowrap">
                            {order.supplierName}
                          </TableCell>
                          <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465]">
                            {formatOrderItemsSummary(order)}
                          </TableCell>
                          <TableCell className="py-4 text-left text-[13px] font-normal text-[#102A2C] tabular-nums whitespace-nowrap">
                            {formatRupiah(order.totalCost)}
                          </TableCell>
                          <TableCell className="py-4 text-left whitespace-nowrap">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                                badge.className
                              )}
                            >
                              {badge.label}
                            </span>
                          </TableCell>
                          <TableCell className="pr-0 py-4 text-right whitespace-nowrap">
                            <Link
                              href={`/pesanan/${order.id}`}
                              className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                            >
                              Detail
                            </Link>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile cards */}
              <div className="divide-y divide-[#DCE4E3] md:hidden">
                {filteredOrders.map((order) => {
                  const badge = getStatusBadge(order.status);
                  return (
                    <div
                      key={order.id}
                      className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-[#102A2C]">
                          {order.supplierName}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[13px]">
                        <span className="font-normal text-[#526465]">
                          {formatOrderItemsSummary(order)}
                        </span>
                        <span className="shrink-0 font-normal text-[#102A2C] tabular-nums">
                          {formatRupiah(order.totalCost)}
                        </span>
                      </div>
                      <div className="flex justify-end pt-1">
                        <Link
                          href={`/pesanan/${order.id}`}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                        >
                          Detail
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
