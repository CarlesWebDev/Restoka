"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatDateTime,
  formatNumber,
  formatRupiah,
  notifyShellRefresh,
  setBreadcrumbDetail,
  type ApiAgentLog,
  type ApiIngredient,
  type ApiProposalDetail,
  type ApiProposalOption,
  type ApiProposalType,
  type ApiSupplier,
} from "@/lib/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DetailPageSkeleton } from "@/components/restoka/page-skeletons";

function getTriggerMeta(type: ApiProposalType) {
  switch (type) {
    case "out_of_stock":
      return {
        label: "Stok pemasok habis",
        badgeClass: "bg-[#FDECE7] text-[#A63817]",
      };
    case "low_stock":
      return {
        label: "Stok menipis",
        badgeClass: "bg-[#FDECE7] text-[#A63817]",
      };
    case "price_increase":
      return {
        label: "Harga naik",
        badgeClass: "bg-[#EEF2F2] text-[#526465]",
      };
  }
}

function getProposalTitle(proposal: ApiProposalDetail): string {
  switch (proposal.type) {
    case "out_of_stock":
      return `Pengganti untuk ${proposal.ingredientName}`;
    case "price_increase":
      return `Kenaikan harga ${proposal.ingredientName}`;
    case "low_stock":
      return `Pengadaan ${proposal.ingredientName}`;
  }
}

const LOG_ACTION_LABELS: Record<string, string> = {
  parse_supplier_message: "Membaca balasan pemasok",
  check_stock: "Memeriksa stok",
  compare_suppliers: "Membandingkan pemasok",
  calculate_menu_impact: "Menghitung dampak ke menu",
  create_proposal: "Menyusun usulan",
  create_purchase_order_draft: "Membuat draf pesanan",
  order_created: "Draf pesanan dibuat",
  order_updated: "Pesanan diubah",
  order_approved: "Pesanan disetujui",
  order_rejected: "Pesanan ditolak",
  order_sent: "Pesanan dikirim ke WhatsApp",
  order_out_of_stock: "Pesanan ditandai stok habis",
  agent_run_started: "Memulai pemeriksaan stok",
  agent_run_completed: "Pemeriksaan stok selesai",
};

function getLogTitle(action: string): string {
  return LOG_ACTION_LABELS[action] ?? action.replaceAll("_", " ");
}

function getLogSubtitle(log: ApiAgentLog): string {
  const detail = log.detail;
  if (detail) {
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
    if (typeof detail.optionCount === "number") {
      return `${detail.optionCount} pilihan dibandingkan`;
    }
    if (typeof detail.ingredientName === "string") {
      return detail.ingredientName;
    }
  }
  return formatDateTime(log.createdAt);
}

export default function UsulanDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const proposalId = params.id;

  const [proposal, setProposal] = React.useState<ApiProposalDetail | null>(
    null
  );
  const [suppliers, setSuppliers] = React.useState<ApiSupplier[]>([]);
  const [ingredients, setIngredients] = React.useState<ApiIngredient[]>([]);
  const [agentLogs, setAgentLogs] = React.useState<ApiAgentLog[]>([]);

  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [selectedOptionId, setSelectedOptionId] = React.useState<string>("");
  const [confirmSwitchOpen, setConfirmSwitchOpen] = React.useState(false);
  const [isCreatingOrder, setIsCreatingOrder] = React.useState(false);

  const fetchDetail = React.useCallback(async () => {
    setIsLoading(true);
    setNotFound(false);
    setLoadError(null);
    try {
      const [prop, sups, ings, logs] = await Promise.all([
        api.getProposal(proposalId),
        api.getSuppliers(),
        api.getIngredients(),
        api.getAgentLogs(proposalId),
      ]);
      setProposal(prop);
      setSuppliers(sups);
      setIngredients(ings);
      setAgentLogs(logs);

      const orderOpts = prop.options.filter((o) => o.type === "order");
      const rec = orderOpts.find((o) => o.isRecommended) ?? orderOpts[0];
      setSelectedOptionId(rec?.id ?? "");
      setBreadcrumbDetail(prop.ingredientName);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat detail usulan."
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [proposalId]);

  React.useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const [prop, sups, ings, logs] = await Promise.all([
          api.getProposal(proposalId),
          api.getSuppliers(),
          api.getIngredients(),
          api.getAgentLogs(proposalId),
        ]);
        if (cancelled) return;
        setProposal(prop);
        setSuppliers(sups);
        setIngredients(ings);
        setAgentLogs(logs);
        setNotFound(false);
        setLoadError(null);

        const orderOpts = prop.options.filter((o) => o.type === "order");
        const rec = orderOpts.find((o) => o.isRecommended) ?? orderOpts[0];
        setSelectedOptionId(rec?.id ?? "");
        setBreadcrumbDetail(prop.ingredientName);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat detail usulan."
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
      setBreadcrumbDetail(null);
    };
  }, [proposalId]);

  const supplierMap = React.useMemo(() => {
    const map = new Map<string, ApiSupplier>();
    for (const sup of suppliers) {
      map.set(sup.id, sup);
    }
    return map;
  }, [suppliers]);

  const ingredientMap = React.useMemo(() => {
    const map = new Map<string, ApiIngredient>();
    for (const ing of ingredients) {
      map.set(ing.id, ing);
    }
    return map;
  }, [ingredients]);

  const orderOptions = React.useMemo(
    () => proposal?.options.filter((o) => o.type === "order") ?? [],
    [proposal]
  );

  const substituteOptions = React.useMemo(
    () => proposal?.options.filter((o) => o.type === "substitute") ?? [],
    [proposal]
  );

  const menuChangeOptions = React.useMemo(
    () => proposal?.options.filter((o) => o.type === "menu_change") ?? [],
    [proposal]
  );

  const recommendedOption = React.useMemo(
    () =>
      orderOptions.find((o) => o.isRecommended) ?? orderOptions[0] ?? null,
    [orderOptions]
  );

  if (isLoading) {
    return <DetailPageSkeleton />;
  }

  if (notFound || (!proposal && !loadError)) {
    return (
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-10 text-center">
        <h1 className="text-[18px] font-bold text-[#102A2C]">
          Usulan tidak ditemukan
        </h1>
        <p className="mt-1.5 text-[13px] text-[#526465]">
          Usulan yang Anda cari mungkin sudah dihapus atau berasal dari data
          usaha lain.
        </p>
        <div className="mt-5 flex justify-center">
          <Link
            href="/usulan"
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
          >
            Kembali ke Usulan
          </Link>
        </div>
      </div>
    );
  }

  if (loadError || !proposal) {
    return (
      <div className="rounded-2xl border border-[#F4C9BC] bg-white px-6 py-10 text-center">
        <h1 className="text-[16px] font-bold text-[#A63817]">
          Gagal memuat detail usulan
        </h1>
        <p className="mt-1.5 text-[13px] text-[#526465]">
          {loadError ?? "Terjadi kesalahan."}
        </p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link
            href="/usulan"
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] hover:bg-[#E2E8E8]"
          >
            Kembali ke Usulan
          </Link>
          <button
            type="button"
            onClick={() => void fetchDetail()}
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
          >
            Muat ulang
          </button>
        </div>
      </div>
    );
  }

  const activeOptionId = selectedOptionId || recommendedOption?.id || "";
  const selectedOption =
    orderOptions.find((o) => o.id === activeOptionId) ?? recommendedOption;

  const getOptionSupplierName = (option: ApiProposalOption | null) => {
    if (!option?.supplierId) return "Pemasok";
    return supplierMap.get(option.supplierId)?.name ?? "Pemasok";
  };

  const selectedSupplierName = getOptionSupplierName(selectedOption);
  const recommendedSupplierName = getOptionSupplierName(recommendedOption);

  const existingActiveOrder = selectedOption?.orders.find(
    (order) => order.status !== "rejected"
  );

  const triggerMeta = getTriggerMeta(proposal.type);
  const proposalIngredient = ingredientMap.get(proposal.ingredientId);
  const fallbackSubstitutes =
    substituteOptions.length === 0
      ? (proposalIngredient?.substitutes ?? [])
      : [];

  const extraCostVsRecommended =
    selectedOption?.totalCost !== null &&
    selectedOption?.totalCost !== undefined &&
    recommendedOption?.totalCost !== null &&
    recommendedOption?.totalCost !== undefined
      ? selectedOption.totalCost - recommendedOption.totalCost
      : 0;

  async function createOrderAndNavigate(option: ApiProposalOption) {
    setIsCreatingOrder(true);
    try {
      const created = await api.createOrder(option.id);
      notifyShellRefresh();
      toast.success(`Draf pesanan ke ${created.supplierName} siap diperiksa.`);
      router.push(`/pesanan/${created.id}`);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Gagal membuat draf pesanan.";
      toast.error(msg);
    } finally {
      setIsCreatingOrder(false);
    }
  }

  function handlePrimaryAction() {
    if (!selectedOption || isCreatingOrder) return;

    if (existingActiveOrder) {
      router.push(`/pesanan/${existingActiveOrder.id}`);
      return;
    }

    if (!selectedOption.isRecommended && orderOptions.length > 1) {
      setConfirmSwitchOpen(true);
      return;
    }

    void createOrderAndNavigate(selectedOption);
  }

  const primaryButtonLabel = isCreatingOrder
    ? "Menyiapkan draf..."
    : existingActiveOrder
      ? "Periksa draf pesanan"
      : selectedOption && !selectedOption.isRecommended
        ? `Ganti ke ${selectedSupplierName}`
        : "Buat draf pesanan";

  const actionHelperText = existingActiveOrder
    ? `Draf pesanan ke ${existingActiveOrder.supplierName} sudah disiapkan.`
    : selectedOption && !selectedOption.isRecommended && recommendedOption
      ? `Draf baru ke ${selectedSupplierName} akan dibuat menggantikan saran utama.`
      : "Draf bisa diubah atau ditolak sebelum dikirim ke WhatsApp.";

  const orderedLogs = [...agentLogs].reverse();

  return (
    <div className="flex flex-col gap-5">
      {/* Full-width Header Card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <span
          className={cn(
            "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
            triggerMeta.badgeClass
          )}
        >
          {triggerMeta.label}
        </span>

        <h1 className="mt-2.5 text-[20px] font-bold tracking-tight text-[#102A2C]">
          {getProposalTitle(proposal)}
        </h1>
        <p className="mt-1 text-[13px] text-[#526465]">{proposal.summary}</p>
      </section>

      {/* 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Menu change options (e.g. price_increase impact) */}
          {menuChangeOptions.length > 0 && (
            <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Dampak ke menu & harga jual
              </h2>
              <div className="mt-3 space-y-2.5">
                {menuChangeOptions.map((opt) => (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-[#DCE4E3] bg-[#F7FAFA] px-4 py-3 text-[13px] text-[#102A2C]"
                  >
                    {opt.explanation}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Main comparison card (11d, 11e) */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-base font-semibold text-[#102A2C] mb-4">
              Pilih pemasok
            </h2>

            {orderOptions.length === 0 ? (
              <p className="text-[13px] text-[#526465]">
                Belum ada pilihan pemasok yang tersedia untuk bahan ini.
              </p>
            ) : (
              <div
                role="radiogroup"
                aria-label="Pilihan pemasok"
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                {orderOptions.map((option) => {
                  const isSelected = selectedOption?.id === option.id;
                  const sup = option.supplierId
                    ? supplierMap.get(option.supplierId)
                    : undefined;
                  const supName = sup?.name ?? "Pemasok";
                  const supPrice = sup?.prices.find(
                    (p) => p.ingredientId === proposal.ingredientId
                  );
                  const minOrder = supPrice?.minOrderPacks;
                  const hasWaste =
                    option.expectedWasteQty !== null &&
                    option.expectedWasteQty > 0;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedOptionId(option.id)}
                      className={cn(
                        "flex flex-col justify-between rounded-xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F]",
                        isSelected
                          ? "border-[#0F6B6F] bg-white ring-1 ring-[#0F6B6F]"
                          : "border-[#DCE4E3] bg-white hover:border-[#B8C7C6]"
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={cn(
                                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                isSelected
                                  ? "border-[#0F6B6F] bg-white"
                                  : "border-[#C2CECD] bg-white"
                              )}
                            >
                              {isSelected && (
                                <span className="size-2 rounded-full bg-[#0F6B6F]" />
                              )}
                            </span>
                            <span className="truncate text-[14px] font-semibold text-[#102A2C]">
                              {supName}
                            </span>
                          </div>

                          {option.isRecommended ? (
                            <span className="inline-flex shrink-0 items-center rounded-md bg-[#DCEAE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F6B6F]">
                              Disarankan
                            </span>
                          ) : minOrder ? (
                            <span className="inline-flex shrink-0 items-center rounded-md bg-[#EEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#526465]">
                              Minimal {minOrder} pak
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-3.5 text-[24px] font-bold tracking-tight text-[#102A2C] tabular-nums">
                          {formatRupiah(option.totalCost)}
                        </p>

                        <p className="mt-2 text-[13px] leading-relaxed text-[#526465]">
                          {option.explanation}
                        </p>

                        {hasWaste && (
                          <p className="mt-2 text-[12px] font-medium text-[#A63817] tabular-nums">
                            Perkiraan sisa basi:{" "}
                            {formatNumber(option.expectedWasteQty)}{" "}
                            {proposalIngredient?.uom ?? ""}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Inline substitute strip from proposal options */}
            {substituteOptions.map((opt) => {
              const subIng = opt.ingredientId
                ? ingredientMap.get(opt.ingredientId)
                : undefined;
              return (
                <div
                  key={opt.id}
                  className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#EEF2F2] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#102A2C]">
                      {subIng
                        ? `${subIng.name} bisa dipakai sambil menunggu`
                        : "Bahan pengganti sementara tersedia"}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#526465]">
                      {subIng
                        ? `Sisa ${formatNumber(subIng.stockQty)} ${subIng.uom}. ${opt.explanation}`
                        : opt.explanation}
                    </p>
                  </div>
                  <span className="shrink-0 text-[12px] font-medium text-[#526465]">
                    Pengganti
                  </span>
                </div>
              );
            })}

            {/* Inline substitute strip fallback from ingredient substitutes */}
            {fallbackSubstitutes.map((sub) => (
              <div
                key={sub.ingredientId}
                className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#EEF2F2] px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#102A2C]">
                    {sub.name} bisa dipakai sambil menunggu
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#526465]">
                    Sisa {formatNumber(sub.stockQty)}{" "}
                    {proposalIngredient?.uom ?? ""}
                    {sub.note ? `. ${sub.note}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[12px] font-medium text-[#526465]">
                  Pengganti
                </span>
              </div>
            ))}

            {/* Action row */}
            {orderOptions.length > 0 && (
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12px] text-[#526465]">{actionHelperText}</p>

                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  disabled={!selectedOption || isCreatingOrder}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
                >
                  {primaryButtonLabel}
                </button>
              </div>
            )}
          </section>

          {/* Balasan Pemasok card (plain text only) */}
          {proposal.supplierMessage && (
            <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
              <h2 className="text-[14px] font-semibold text-[#102A2C]">
                Balasan Pemasok
              </h2>
              <div className="mt-3 rounded-xl bg-[#F7FAFA] px-4 py-3 text-[13px] leading-relaxed text-[#102A2C] whitespace-pre-wrap">
                {proposal.supplierMessage}
              </div>
            </section>
          )}
        </div>

        {/* Right column */}
        <aside className="lg:col-span-4">
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-[14px] font-semibold text-[#102A2C]">
              Yang dikerjakan Restoka
            </h2>

            {orderedLogs.length === 0 ? (
              <p className="mt-3 text-[13px] text-[#526465]">
                Belum ada catatan langkah untuk usulan ini.
              </p>
            ) : (
              <ol className="mt-4 space-y-3.5">
                {orderedLogs.map((log) => (
                  <li key={log.id} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] text-white">
                      <Check className="size-3 stroke-[3]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#102A2C]">
                        {getLogTitle(log.action)}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#526465]">
                        {getLogSubtitle(log)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>

      {/* 11f Confirm non-recommended supplier modal */}
      <Dialog open={confirmSwitchOpen} onOpenChange={setConfirmSwitchOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
              Ganti ke {selectedSupplierName}?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#526465]">
              Draf ke {recommendedSupplierName} akan dilewati, lalu draf baru ke{" "}
              {selectedSupplierName} akan dibuat.
            </DialogDescription>
          </DialogHeader>

          {selectedOption && (
            <div className="bg-[#FDECE7] border border-[#F4C9BC] rounded-xl px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#A63817]">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-[#A63817]" />
              <div className="space-y-1">
                {extraCostVsRecommended > 0 && (
                  <p className="tabular-nums">
                    Total biaya lebih mahal{" "}
                    <strong>{formatRupiah(extraCostVsRecommended)}</strong>{" "}
                    dibanding {recommendedSupplierName}.
                  </p>
                )}
                {selectedOption.expectedWasteQty !== null &&
                  selectedOption.expectedWasteQty > 0 && (
                    <p className="tabular-nums">
                      Sekitar{" "}
                      <strong>
                        {formatNumber(selectedOption.expectedWasteQty)}{" "}
                        {proposalIngredient?.uom ?? ""}
                      </strong>{" "}
                      berisiko terbuang basi sebelum habis terpakai.
                    </p>
                  )}
                {extraCostVsRecommended <= 0 &&
                  (!selectedOption.expectedWasteQty ||
                    selectedOption.expectedWasteQty <= 0) && (
                    <p>
                      Pastikan syarat minimal pesanan dan jadwal kirim{" "}
                      {selectedSupplierName} sesuai kebutuhan Anda.
                    </p>
                  )}
              </div>
            </div>
          )}

          <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                if (recommendedOption) {
                  setSelectedOptionId(recommendedOption.id);
                }
                setConfirmSwitchOpen(false);
              }}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isCreatingOrder}
              onClick={() => {
                setConfirmSwitchOpen(false);
                if (selectedOption) {
                  void createOrderAndNavigate(selectedOption);
                }
              }}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
            >
              Ganti ke {selectedSupplierName}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
