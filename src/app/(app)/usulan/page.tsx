"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  useRestokaStore,
  type ProposalTrigger,
} from "@/lib/mock-store";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";

const STREAM_STEPS = [
  "Membaca catatan penjualan 3 hari terakhir",
  "Menghitung sisa hari setiap bahan",
  "Membandingkan harga, minimal pesan, dan risiko sisa basi",
  "Menyusun usulan pengadaan paling hemat",
];

function getTriggerBadge(trigger: ProposalTrigger) {
  switch (trigger) {
    case "out_of_stock":
      return {
        label: "Stok pemasok habis",
        className: "bg-[#FDECE7] text-[#A63817]",
      };
    case "low_stock":
      return {
        label: "Stok menipis",
        className: "bg-[#FDECE7] text-[#A63817]",
      };
    case "price_increase":
      return {
        label: "Harga naik",
        className: "bg-[#EEF2F2] text-[#526465]",
      };
  }
}

function UsulanPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const proposals = useRestokaStore((s) => s.proposals);
  const runAgentCheck = useRestokaStore((s) => s.runAgentCheck);

  const [isStreamingCheck, setIsStreamingCheck] = React.useState(false);
  const [streamStepIndex, setStreamStepIndex] = React.useState(0);
  const [allSafeNotice, setAllSafeNotice] = React.useState(false);

  const timersRef = React.useRef<number[]>([]);
  const autoCheckedRef = React.useRef(false);

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  React.useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const startStreamingCheck = React.useCallback(() => {
    clearTimers();
    setAllSafeNotice(false);
    setIsStreamingCheck(true);
    setStreamStepIndex(0);

    STREAM_STEPS.forEach((_, idx) => {
      if (idx === 0) return;
      const t = window.setTimeout(() => {
        setStreamStepIndex(idx);
      }, idx * 550);
      timersRef.current.push(t);
    });

    const finishTimer = window.setTimeout(() => {
      const created = runAgentCheck();
      setIsStreamingCheck(false);
      if (created) {
        toast.success(`Usulan baru siap diperiksa: ${created.title}`);
        router.push(`/usulan/${created.id}`);
      } else {
        setAllSafeNotice(true);
        toast.info("Semua stok aman. Tidak ada pengadaan yang mendesak.");
      }
    }, STREAM_STEPS.length * 550 + 250);
    timersRef.current.push(finishTimer);
  }, [clearTimers, router, runAgentCheck]);

  React.useEffect(() => {
    if (searchParams.get("cek") === "1" && !autoCheckedRef.current) {
      autoCheckedRef.current = true;
      startStreamingCheck();
    }
  }, [searchParams, startStreamingCheck]);

  return (
    <div className="flex flex-col gap-5">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
              Usulan
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Restoka memeriksa stok dan pemasok, lalu menyarankan apa yang
              perlu dibeli.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/riwayat-aktivitas"
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
            >
              Riwayat aktivitas
            </Link>

            <button
              type="button"
              onClick={startStreamingCheck}
              disabled={isStreamingCheck}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
            >
              {isStreamingCheck ? "Memeriksa..." : "Cek stok"}
            </button>
          </div>
        </div>
      </section>

      {/* 11j Live streaming check panel */}
      {isStreamingCheck && (
        <section
          aria-live="polite"
          className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Restoka sedang memeriksa stok dan pemasok...
              </h2>
              <p className="mt-0.5 text-[13px] text-[#526465]">
                Menghitung kebutuhan bahan dan memeriksa risiko sisa terbuang.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                clearTimers();
                setIsStreamingCheck(false);
              }}
              className="inline-flex h-8 items-center justify-center rounded-full bg-[#EEF2F2] px-3.5 text-[12px] font-medium text-[#102A2C] hover:bg-[#E2E8E8]"
            >
              Batal
            </button>
          </div>

          <ol className="mt-4 space-y-2.5">
            {STREAM_STEPS.map((step, idx) => {
              const done = idx < streamStepIndex;
              const current = idx === streamStepIndex;
              return (
                <li
                  key={step}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px]",
                    current
                      ? "bg-[#F4F7F7] font-medium text-[#102A2C]"
                      : done
                        ? "text-[#102A2C]"
                        : "text-[#7A8B8C]"
                  )}
                >
                  {done ? (
                    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] text-white">
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  ) : current ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-[#0F6B6F]" />
                  ) : (
                    <span className="size-5 shrink-0 rounded-full border-2 border-[#DCE4E3] bg-white" />
                  )}
                  <span>{step}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Safe stock banner if check found no urgent issues */}
      {!isStreamingCheck && allSafeNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]">
          <span>
            Semua stok masih aman. Belum ada pengadaan mendesak yang perlu
            dibuat hari ini.
          </span>
          <button
            type="button"
            onClick={() => setAllSafeNotice(false)}
            className="text-[12px] font-semibold underline underline-offset-2"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 11b Empty state */}
      {!isStreamingCheck && proposals.length === 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-10 text-center">
          <h2 className="text-[16px] font-semibold text-[#102A2C]">
            Belum ada usulan
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] text-[#526465]">
            Klik Cek stok agar Restoka menghitung kebutuhan bahan dan
            membandingkan pemasok yang paling hemat untuk usaha Anda.
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={startStreamingCheck}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Cek stok
            </button>
          </div>
        </section>
      )}

      {/* 11a Proposal table */}
      {!isStreamingCheck && proposals.length > 0 && (
        <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-white">
                <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                  <TableHead className="pl-0 text-left text-[12px] font-semibold text-[#526465]">
                    Barang
                  </TableHead>
                  <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                    Alasan
                  </TableHead>
                  <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                    Ringkasan
                  </TableHead>
                  <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                    Dibuat
                  </TableHead>
                  <TableHead className="pr-0 text-right text-[12px] font-semibold text-[#526465]">
                    <span className="sr-only">Aksi</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proposals.map((proposal) => {
                  const badge = getTriggerBadge(proposal.trigger);
                  return (
                    <TableRow
                      key={proposal.id}
                      className="border-b border-[#DCE4E3]/70 last:border-b-0 hover:bg-[#F7FAFA]"
                    >
                      <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] whitespace-nowrap">
                        {proposal.ingredientName}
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
                      <TableCell className="py-4 text-left max-w-md whitespace-normal">
                        <p className="text-[13px] text-[#526465] line-clamp-1">
                          {proposal.summary}
                        </p>
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] text-[#526465] tabular-nums whitespace-nowrap">
                        {proposal.createdAt}
                      </TableCell>
                      <TableCell className="pr-0 py-4 text-right whitespace-nowrap">
                        <Link
                          href={`/usulan/${proposal.id}`}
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

          {/* Mobile list */}
          <div className="divide-y divide-[#DCE4E3] md:hidden">
            {proposals.map((proposal) => {
              const badge = getTriggerBadge(proposal.trigger);
              return (
                <div key={proposal.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold text-[#102A2C]">
                      {proposal.ingredientName}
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
                  <p className="text-[13px] text-[#526465]">
                    {proposal.summary}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[12px] text-[#526465] tabular-nums">
                      {proposal.createdAt}
                    </span>
                    <Link
                      href={`/usulan/${proposal.id}`}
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

export default function UsulanPage() {
  return (
    <React.Suspense fallback={<TablePageSkeleton />}>
      <UsulanPageContent />
    </React.Suspense>
  );
}
