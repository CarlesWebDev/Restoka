"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { cn } from "cn";
import {
  useRestokaStore,
  formatRupiah,
  type PurchaseOrderStatus,
} from "@/lib/mock-store";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function getStatusBadge(status: PurchaseOrderStatus) {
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

export default function PesananPage() {
  const purchaseOrders = useRestokaStore((s) => s.purchaseOrders);
  const googleIntegration = useRestokaStore((s) => s.googleIntegration);

  const activeGmailAlert =
    googleIntegration.status === "connected" &&
    googleIntegration.gmailAlert &&
    !googleIntegration.gmailAlert.dismissed
      ? googleIntegration.gmailAlert
      : null;

  const gmailAlertTargetOrder = activeGmailAlert
    ? purchaseOrders.find(
        (po) =>
          po.status === "sent" &&
          po.supplierName.toLowerCase() ===
            activeGmailAlert.supplierName.toLowerCase()
      ) ??
      purchaseOrders.find(
        (po) =>
          po.supplierName.toLowerCase() ===
          activeGmailAlert.supplierName.toLowerCase()
      )
    : undefined;

  return (
    <div className="flex flex-col gap-5">
      {/* 15h Gmail alert banner */}
      {activeGmailAlert && (
        <div
          role="alert"
          className="bg-[#FDECE7] border border-[#F4C9BC] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0 text-[13px] text-[#A63817]">
            <AlertTriangle className="size-4 shrink-0 text-[#A63817]" />
            <p className="leading-snug">
              {activeGmailAlert.supplierName} membalas lewat email: &ldquo;
              {activeGmailAlert.snippet}&rdquo;
            </p>
          </div>
          <Link
            href={
              gmailAlertTargetOrder
                ? `/pesanan/${gmailAlertTargetOrder.id}`
                : "/pesanan"
            }
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
          >
            Tandai stok habis
          </Link>
        </div>
      )}

      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
          Pesanan
        </h1>
        <p className="mt-1 text-[13px] text-[#526465]">
          Draf dibuat dari usulan. Anda yang menyetujui dan mengirimnya.
        </p>
      </section>

      {/* 12b Empty state */}
      {purchaseOrders.length === 0 ? (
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
      ) : (
        /* 12a Orders table */
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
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
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchaseOrders.map((order) => {
                  const badge = getStatusBadge(order.status);
                  return (
                    <TableRow
                      key={order.id}
                      className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                    >
                      <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C]">
                        {order.supplierName}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465]">
                        {order.ingredientName}, {order.packs} {order.packUnit}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] font-normal text-[#102A2C] tabular-nums">
                        {formatRupiah(order.totalCost)}
                      </TableCell>
                      <TableCell className="py-4 text-left">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                            badge.className
                          )}
                        >
                          {badge.label}
                        </span>
                      </TableCell>
                      <TableCell className="pr-0 py-4 text-right">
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
            {purchaseOrders.map((order) => {
              const badge = getStatusBadge(order.status);
              return (
                <div key={order.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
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
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-normal text-[#526465]">
                      {order.ingredientName}, {order.packs} {order.packUnit}
                    </span>
                    <span className="font-normal text-[#102A2C] tabular-nums">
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
        </section>
      )}
    </div>
  );
}
