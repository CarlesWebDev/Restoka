"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Check, Loader2, XCircle } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatDateTime,
  notifyShellRefresh,
  streamAgentRun,
  type AgentRunPayload,
  type ApiProposalSummary,
  type ApiProposalType,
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

interface LiveStep {
  tool: string;
  label: string;
  status: "running" | "ok" | "error";
}

const TOOL_LABELS: Record<string, string> = {
  parse_supplier_message: "Membaca balasan pemasok",
  check_stock: "Memeriksa stok dan pemakaian bahan",
  compare_suppliers: "Membandingkan harga, minimal pesan, dan risiko sisa basi",
  calculate_menu_impact: "Menghitung dampak ke biaya menu",
  create_proposal: "Menyusun usulan pengadaan paling hemat",
  create_purchase_order_draft: "Menyiapkan draf pesanan",
};

function getToolLabel(tool: string): string {
  return TOOL_LABELS[tool] ?? tool.replaceAll("_", " ");
}

function getTriggerBadge(type: ApiProposalType) {
  switch (type) {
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

type RunBanner =
  | { kind: "no_action_needed"; message: string }
  | { kind: "out_of_scope"; message: string }
  | { kind: "rate_limit"; message: string }
  | { kind: "error"; message: string };

function UsulanPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [proposals, setProposals] = React.useState<ApiProposalSummary[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [isStreamingCheck, setIsStreamingCheck] = React.useState(false);
  const [liveSteps, setLiveSteps] = React.useState<LiveStep[]>([]);
  const [runBanner, setRunBanner] = React.useState<RunBanner | null>(null);
  const [lastPayload, setLastPayload] = React.useState<AgentRunPayload>({});

  const activeRunIdRef = React.useRef(0);
  const autoCheckedKeyRef = React.useRef<string | null>(null);

  const fetchProposals = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.getProposals();
      setProposals(data);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat daftar usulan.";
      setLoadError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const data = await api.getProposals();
        if (!cancelled) {
          setProposals(data);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat daftar usulan.";
          setLoadError(msg);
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

  React.useEffect(() => {
    const ref = activeRunIdRef;
    return () => {
      ref.current += 1;
    };
  }, []);

  const startStreamingCheck = React.useCallback(
    async (payload: AgentRunPayload = {}) => {
      const runToken = activeRunIdRef.current + 1;
      activeRunIdRef.current = runToken;

      setLastPayload(payload);
      setRunBanner(null);
      setIsStreamingCheck(true);
      setLiveSteps([
        {
          tool: "check_stock",
          label: getToolLabel("check_stock"),
          status: "running",
        },
      ]);

      try {
        const result = await streamAgentRun(payload, (evt) => {
          if (activeRunIdRef.current !== runToken) return;
          if (evt.event === "step") {
            const { tool, status } = evt.data;
            setLiveSteps((prev) => {
              const existingIdx = prev.findIndex((item) => item.tool === tool);
              if (existingIdx >= 0) {
                return prev.map((item, idx) =>
                  idx === existingIdx ? { ...item, status } : item
                );
              }
              return [
                ...prev,
                {
                  tool,
                  label: getToolLabel(tool),
                  status,
                },
              ];
            });
          }
        });

        if (activeRunIdRef.current !== runToken) return;

        setIsStreamingCheck(false);
        notifyShellRefresh();

        if (result.status === "action_proposed" && result.proposalId) {
          toast.success("Usulan baru siap diperiksa.");
          router.push(`/usulan/${result.proposalId}`);
          return;
        }

        if (result.status === "no_action_needed") {
          const message =
            result.summary?.trim() ||
            "Semua stok aman. Belum ada yang perlu dipesan.";
          setRunBanner({ kind: "no_action_needed", message });
          void fetchProposals();
          return;
        }

        if (result.status === "out_of_scope") {
          const message =
            result.summary?.trim() ||
            "Permintaan ini di luar cakupan pemeriksaan stok Restoka.";
          setRunBanner({ kind: "out_of_scope", message });
          return;
        }

        void fetchProposals();
      } catch (err) {
        if (activeRunIdRef.current !== runToken) return;
        setIsStreamingCheck(false);

        if (
          err instanceof ApiClientError &&
          (err.status === 429 || err.code === "AGENT_LIMIT")
        ) {
          setRunBanner({
            kind: "rate_limit",
            message: err.message,
          });
          return;
        }

        const message =
          err instanceof ApiClientError
            ? err.message
            : "Terjadi kesalahan saat memeriksa stok. Silakan coba lagi.";
        setRunBanner({ kind: "error", message });
      }
    },
    [fetchProposals, router]
  );

  React.useEffect(() => {
    const cekParam = searchParams.get("cek");
    const priceSupplierId = searchParams.get("priceSupplierId");
    const triggerKey = priceSupplierId
      ? `price:${priceSupplierId}`
      : cekParam === "1"
        ? "cek:1"
        : null;

    if (!triggerKey || autoCheckedKeyRef.current === triggerKey) {
      return;
    }

    autoCheckedKeyRef.current = triggerKey;
    const payload: AgentRunPayload = priceSupplierId
      ? { priceSupplierId }
      : {};
    void startStreamingCheck(payload);
  }, [searchParams, startStreamingCheck]);

  function handleCancelStream() {
    activeRunIdRef.current += 1;
    setIsStreamingCheck(false);
    setLiveSteps([]);
  }

  if (isLoading && !isStreamingCheck) {
    return <TablePageSkeleton />;
  }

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
              onClick={() => void startStreamingCheck({})}
              disabled={isStreamingCheck}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
            >
              {isStreamingCheck ? "Memeriksa..." : "Cek stok"}
            </button>
          </div>
        </div>
      </section>

      {/* 11c / 11j Live streaming check panel */}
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
              onClick={handleCancelStream}
              className="inline-flex h-8 items-center justify-center rounded-full bg-[#EEF2F2] px-3.5 text-[12px] font-medium text-[#102A2C] hover:bg-[#E2E8E8]"
            >
              Batal
            </button>
          </div>

          <ol className="mt-4 space-y-2.5">
            {liveSteps.map((step) => {
              const isOk = step.status === "ok";
              const isRunning = step.status === "running";
              const isErr = step.status === "error";

              return (
                <li
                  key={step.tool}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px]",
                    isRunning
                      ? "bg-[#F4F7F7] font-medium text-[#102A2C]"
                      : isErr
                        ? "bg-[#FDECE7] text-[#A63817]"
                        : "text-[#102A2C]"
                  )}
                >
                  {isOk ? (
                    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] text-white">
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  ) : isRunning ? (
                    <Loader2 className="size-5 shrink-0 animate-spin text-[#0F6B6F]" />
                  ) : (
                    <XCircle className="size-5 shrink-0 text-[#A63817]" />
                  )}
                  <span>{step.label}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 11g Calm green/mint banner for no_action_needed */}
      {!isStreamingCheck && runBanner?.kind === "no_action_needed" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]"
        >
          <span>{runBanner.message}</span>
          <button
            type="button"
            onClick={() => setRunBanner(null)}
            className="text-[12px] font-semibold underline underline-offset-2"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 11m Neutral banner for out_of_scope */}
      {!isStreamingCheck && runBanner?.kind === "out_of_scope" && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE4E3] bg-[#EEF2F2] px-4 py-3 text-[13px] font-medium text-[#334849]"
        >
          <span>{runBanner.message}</span>
          <button
            type="button"
            onClick={() => setRunBanner(null)}
            className="text-[12px] font-semibold text-[#102A2C] underline underline-offset-2"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 11i Rate-limit coral banner */}
      {!isStreamingCheck && runBanner?.kind === "rate_limit" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4C9BC] bg-[#FDECE7] px-4 py-3 text-[13px] font-medium text-[#A63817]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0 text-[#A63817]" />
            <span>{runBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setRunBanner(null)}
            className="text-[12px] font-semibold underline underline-offset-2"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 11h Error banner with retry */}
      {!isStreamingCheck && runBanner?.kind === "error" && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4C9BC] bg-[#FDECE7] px-4 py-3 text-[13px] font-medium text-[#A63817]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0 text-[#A63817]" />
            <span>{runBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => void startStreamingCheck(lastPayload)}
            className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* Load error state */}
      {!isStreamingCheck && loadError && (
        <section className="rounded-2xl border border-[#F4C9BC] bg-white px-6 py-8 text-center">
          <p className="text-[15px] font-semibold text-[#A63817]">
            Gagal memuat daftar usulan
          </p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-[#526465]">
            {loadError}
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void fetchProposals()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Muat ulang
            </button>
          </div>
        </section>
      )}

      {/* 11b Empty state */}
      {!isStreamingCheck && !loadError && proposals.length === 0 && (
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
              onClick={() => void startStreamingCheck({})}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Cek stok
            </button>
          </div>
        </section>
      )}

      {/* 11a Proposal table */}
      {!isStreamingCheck && !loadError && proposals.length > 0 && (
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
                  const badge = getTriggerBadge(proposal.type);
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
                        {formatDateTime(proposal.createdAt)}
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
              const badge = getTriggerBadge(proposal.type);
              return (
                <div
                  key={proposal.id}
                  className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                >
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
                      {formatDateTime(proposal.createdAt)}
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
