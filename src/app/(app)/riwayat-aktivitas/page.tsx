"use client";

import * as React from "react";
import Link from "next/link";
import { useRestokaStore } from "@/lib/mock-store";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function RiwayatAktivitasPage() {
  const agentLogs = useRestokaStore((s) => s.agentLogs);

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

      {/* 13b Empty state */}
      {agentLogs.length === 0 ? (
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
      ) : (
        /* 13a Activity table */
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
                {agentLogs.map((log) => (
                  <TableRow
                    key={log.id}
                    className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                  >
                    <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] tabular-nums whitespace-nowrap">
                      {log.timestamp}
                    </TableCell>
                    <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465] whitespace-nowrap">
                      {log.actor}
                    </TableCell>
                    <TableCell className="py-4 text-left text-[13px] font-normal text-[#526465] whitespace-nowrap">
                      {log.action}
                    </TableCell>
                    <TableCell className="pr-0 py-4 text-left text-[13px] font-normal text-[#526465] whitespace-normal">
                      {log.detail}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile list */}
          <div className="divide-y divide-[#DCE4E3] md:hidden">
            {agentLogs.map((log) => (
              <div key={log.id} className="py-4 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[12px] text-[#526465]">
                  <span className="font-medium text-[#102A2C]">{log.actor}</span>
                  <span className="tabular-nums">{log.timestamp}</span>
                </div>
                <p className="text-[13px] font-semibold text-[#102A2C]">
                  {log.action}
                </p>
                <p className="text-[13px] text-[#526465]">{log.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
