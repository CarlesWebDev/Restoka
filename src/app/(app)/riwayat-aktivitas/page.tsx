"use client";

import * as React from "react";
import Link from "next/link";
import {
  api,
  ApiClientError,
  formatDateTime,
  formatRupiah,
  type ApiAgentLog,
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

const ACTION_LABELS: Record<string, string> = {
  parse_supplier_message: "Membaca balasan pemasok",
  check_stock: "Memeriksa stok",
  compare_suppliers: "Membandingkan pemasok",
  calculate_menu_impact: "Menghitung dampak ke menu",
  create_proposal: "Menyusun usulan",
  create_purchase_order_draft: "Membuat draf pesanan",
  order_created: "Membuat draf pesanan",
  order_updated: "Mengubah pesanan",
  order_approved: "Menyetujui pesanan",
  order_rejected: "Menolak pesanan",
  order_sent: "Mengirim pesanan ke WhatsApp",
  order_out_of_stock: "Menandai stok pemasok habis",
  agent_run_started: "Memulai pemeriksaan stok",
  agent_run_completed: "Pemeriksaan stok selesai",
};

function formatActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action.replaceAll("_", " ");
}

function formatLogResult(log: ApiAgentLog): string {
  const detail = log.detail;
  if (!detail) return "Berhasil";

  if (typeof detail.summary === "string" && detail.summary.trim()) {
    return detail.summary.trim();
  }
  if (typeof detail.message === "string" && detail.message.trim()) {
    return detail.message.trim();
  }
  if (typeof detail.reason === "string" && detail.reason.trim()) {
    return detail.reason.trim();
  }
  if (
    typeof detail.supplierName === "string" &&
    typeof detail.totalCost === "number"
  ) {
    return `${detail.supplierName}, ${formatRupiah(detail.totalCost)}`;
  }
  if (typeof detail.supplierName === "string") {
    return detail.supplierName;
  }
  if (typeof detail.ingredientName === "string") {
    return detail.ingredientName;
  }
  if (typeof detail.status === "string") {
    return detail.status.replaceAll("_", " ");
  }

  return "Tercatat";
}

export default function RiwayatAktivitasPage() {
  const [agentLogs, setAgentLogs] = React.useState<ApiAgentLog[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const fetchLogs = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.getAgentLogs();
      setAgentLogs(data);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat riwayat aktivitas."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const data = await api.getAgentLogs();
        if (!cancelled) {
          setAgentLogs(data);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat riwayat aktivitas."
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

  if (isLoading) {
    return <TablePageSkeleton />;
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
              Riwayat aktivitas
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Semua yang dikerjakan Restoka dan Anda, terbaru di atas.
            </p>
          </div>

          <Link
            href="/usulan"
            className="inline-flex h-9 w-fit shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
          >
            Kembali ke usulan
          </Link>
        </div>
      </section>

      {/* Error state */}
      {loadError && (
        <section className="rounded-2xl border border-[#F4C9BC] bg-white px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[#A63817]">
            Gagal memuat riwayat aktivitas
          </p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#526465]">
            {loadError}
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void fetchLogs()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Muat ulang
            </button>
          </div>
        </section>
      )}

      {/* 13b Empty state */}
      {!loadError && agentLogs.length === 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-10 text-center">
          <h2 className="text-[16px] font-semibold text-[#102A2C]">
            Belum ada riwayat aktivitas
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#526465]">
            Setiap kali Restoka memeriksa stok atau Anda menyetujui pesanan,
            jejak aktivitasnya akan muncul otomatis di sini.
          </p>
          <div className="mt-5 flex justify-center">
            <Link
              href="/usulan"
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Buka usulan
            </Link>
          </div>
        </section>
      )}

      {/* 13a Activity table */}
      {!loadError && agentLogs.length > 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-white">
                <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                  <TableHead className="pl-0 text-left text-[12px] font-semibold text-[#526465]">
                    Waktu
                  </TableHead>
                  <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                    Oleh
                  </TableHead>
                  <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                    Aktivitas
                  </TableHead>
                  <TableHead className="pr-0 text-left text-[12px] font-semibold text-[#526465]">
                    Hasil
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agentLogs.map((log) => {
                  const actorLabel =
                    log.actor === "agent" ? "Restoka" : "Anda";
                  const actionLabel = formatActionLabel(log.action);
                  const resultText = formatLogResult(log);
                  const relatedHref = log.purchaseOrderId
                    ? `/pesanan/${log.purchaseOrderId}`
                    : log.proposalId
                      ? `/usulan/${log.proposalId}`
                      : null;
                  const relatedLabel = log.purchaseOrderId
                    ? "Lihat pesanan"
                    : log.proposalId
                      ? "Lihat usulan"
                      : null;

                  return (
                    <TableRow
                      key={log.id}
                      className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                    >
                      <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] tabular-nums whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465] whitespace-nowrap">
                        {actorLabel}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465] whitespace-nowrap">
                        {actionLabel}
                      </TableCell>
                      <TableCell className="pr-0 py-4 text-left text-[13px] font-normal text-[#526465] whitespace-normal">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span>{resultText}</span>
                          {relatedHref && relatedLabel && (
                            <Link
                              href={relatedHref}
                              className="text-[12px] font-semibold text-[#0F6B6F] hover:underline underline-offset-2"
                            >
                              {relatedLabel}
                            </Link>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile list */}
          <div className="divide-y divide-[#DCE4E3] md:hidden">
            {agentLogs.map((log) => {
              const actorLabel = log.actor === "agent" ? "Restoka" : "Anda";
              const actionLabel = formatActionLabel(log.action);
              const resultText = formatLogResult(log);
              const relatedHref = log.purchaseOrderId
                ? `/pesanan/${log.purchaseOrderId}`
                : log.proposalId
                  ? `/usulan/${log.proposalId}`
                  : null;
              const relatedLabel = log.purchaseOrderId
                ? "Lihat pesanan"
                : log.proposalId
                  ? "Lihat usulan"
                  : null;

              return (
                <div key={log.id} className="py-4 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[12px] text-[#526465]">
                    <span className="font-medium text-[#102A2C]">
                      {actorLabel}
                    </span>
                    <span className="font-semibold text-[#102A2C] tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[#102A2C]">
                    {actionLabel}
                  </p>
                  <p className="text-[13px] text-[#526465]">{resultText}</p>
                  {relatedHref && relatedLabel && (
                    <div className="pt-1">
                      <Link
                        href={relatedHref}
                        className="text-[12px] font-semibold text-[#0F6B6F] hover:underline underline-offset-2"
                      >
                        {relatedLabel}
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
