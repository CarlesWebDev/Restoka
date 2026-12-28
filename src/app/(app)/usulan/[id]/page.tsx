"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Check } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  useRestokaStore,
  formatNumber,
  formatRupiah,
  type ProposalOption,
  type ProposalTrigger,
} from "@/lib/mock-store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function getTriggerMeta(trigger: ProposalTrigger) {
  switch (trigger) {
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

export default function UsulanDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const proposal = useRestokaStore((s) =>
    s.proposals.find((p) => p.id === params.id)
  );
  const ingredients = useRestokaStore((s) => s.ingredients);
  const suppliers = useRestokaStore((s) => s.suppliers);
  const menuItems = useRestokaStore((s) => s.menuItems);
  const purchaseOrders = useRestokaStore((s) => s.purchaseOrders);
  const createDraftFromOption = useRestokaStore(
    (s) => s.createDraftFromOption
  );

  const recommendedOption = React.useMemo(
    () =>
      proposal?.options.find((o) => o.recommended) ?? proposal?.options[0],
    [proposal]
  );

  const [selectedOptionId, setSelectedOptionId] = React.useState<string>(
    recommendedOption?.id ?? ""
  );
  const [confirmSwitchOpen, setConfirmSwitchOpen] = React.useState(false);

  // Menu impact calculation for 11l (price_increase)
  const menuImpacts = React.useMemo(() => {
    if (!proposal || proposal.trigger !== "price_increase") return [];
    const primaryOption = proposal.options[0];
    const sup = suppliers.find((s) => s.id === primaryOption?.supplierId);
    const supPrice = sup?.prices.find(
      (p) => p.ingredientId === proposal.ingredientId
    );

    const diffPerPack =
      supPrice && supPrice.previousPricePerPack
        ? supPrice.pricePerPack - supPrice.previousPricePerPack
        : 17000;
    const packSize = supPrice?.packSize ?? 1000;
    const diffPerUnit = diffPerPack / Math.max(1, packSize);

    const directMatches = menuItems
      .map((menu) => {
        const recipe = menu.recipes.find(
          (r) => r.ingredientId === proposal.ingredientId
        );
        if (!recipe) return null;
        return {
          menuName: menu.name,
          deltaPerServing: Math.round(diffPerUnit * recipe.quantity),
          currentPrice: menu.price,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (directMatches.length > 0) return directMatches;

    return [
      {
        menuName: menuItems[0]?.name ?? "Kopi Susu",
        deltaPerServing: 600,
        currentPrice: menuItems[0]?.price ?? 22000,
      },
    ];
  }, [menuItems, proposal, suppliers]);

  if (!proposal) {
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

  const activeOptionId = selectedOptionId || recommendedOption?.id || "";
  const selectedOption =
    proposal.options.find((o) => o.id === activeOptionId) ??
    recommendedOption;

  const existingDraftForProposal = purchaseOrders.find(
    (po) =>
      po.proposalId === proposal.id &&
      (selectedOption ? po.supplierId === selectedOption.supplierId : true) &&
      po.status === "draft"
  );

  const triggerMeta = getTriggerMeta(proposal.trigger);

  const extraCostVsRecommended =
    selectedOption && recommendedOption
      ? selectedOption.totalCost - recommendedOption.totalCost
      : 0;

  const sourceSupplierName =
    proposal.sourceSupplierName ??
    purchaseOrders.find((po) => po.id === proposal.replacesOrderId)
      ?.supplierName ??
    (proposal.trigger === "out_of_stock" ? "Pemasok C" : "Pemasok");

  const substituteIngredient = proposal.substitute
    ? ingredients.find((i) => i.id === proposal.substitute?.ingredientId)
    : undefined;

  const timelineSteps = [
    {
      title: "Membaca balasan pemasok",
      result: proposal.supplierMessage
        ? "Pesan stok habis terdeteksi"
        : "Data 3 hari terakhir diperiksa",
    },
    {
      title: "Memeriksa stok",
      result: `Kebutuhan ${proposal.needDays} hari ${proposal.ingredientName}`,
    },
    {
      title: "Membandingkan pemasok",
      result: `${proposal.options.length} pemasok dibandingkan`,
    },
    {
      title: "Menyusun usulan",
      result: `${proposal.options.length} pilihan ditemukan`,
    },
    {
      title: "Membuat draf pesanan",
      result: recommendedOption
        ? `${recommendedOption.supplierName}, ${formatRupiah(recommendedOption.totalCost)}`
        : "Draf siap diperiksa",
    },
  ];

  function proceedToDraft(option: ProposalOption) {
    if (!proposal) return;
    if (
      existingDraftForProposal &&
      existingDraftForProposal.supplierId === option.supplierId
    ) {
      router.push(`/pesanan/${existingDraftForProposal.id}`);
      return;
    }
    const created = createDraftFromOption(proposal.id, option.id);
    if (created) {
      toast.success(`Draf pesanan ${created.code} siap diperiksa.`);
      router.push(`/pesanan/${created.id}`);
    }
  }

  function handlePrimaryAction() {
    if (!selectedOption) return;
    if (!selectedOption.recommended && proposal && proposal.options.length > 1) {
      setConfirmSwitchOpen(true);
      return;
    }
    proceedToDraft(selectedOption);
  }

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
          {proposal.title}
        </h1>
        <p className="mt-1 text-[13px] text-[#526465]">{proposal.summary}</p>
      </section>

      {/* 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* 11l Price increase menu impact breakdown */}
          {proposal.trigger === "price_increase" && menuImpacts.length > 0 && (
            <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Dampak kenaikan harga ke produk
              </h2>
              <p className="mt-1 text-[13px] text-[#526465]">
                Estimasi tambahan biaya bahan baku per porsi berdasarkan resep
                saat ini.
              </p>

              <div className="mt-4 divide-y divide-[#DCE4E3] rounded-xl border border-[#DCE4E3] overflow-hidden">
                {menuImpacts.map((impact) => (
                  <div
                    key={impact.menuName}
                    className="flex items-center justify-between gap-4 bg-white px-4 py-3 text-[13px]"
                  >
                    <div>
                      <p className="font-semibold text-[#102A2C]">
                        {impact.menuName}
                      </p>
                      <p className="text-[12px] text-[#526465] tabular-nums">
                        Harga jual {formatRupiah(impact.currentPrice)}/gelas
                      </p>
                    </div>
                    <span className="inline-flex items-center rounded-md bg-[#FDECE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#A63817] tabular-nums">
                      +{formatRupiah(impact.deltaPerServing)}/gelas
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Main comparison card (11d, 11e) */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-base font-semibold text-[#102A2C] mb-4">
              Pilih pemasok untuk {proposal.needDays} hari
            </h2>

            <div
              role="radiogroup"
              aria-label="Pilihan pemasok"
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {proposal.options.map((option) => {
                const isSelected = selectedOption?.id === option.id;
                const sup = suppliers.find((s) => s.id === option.supplierId);
                const supPrice = sup?.prices.find(
                  (p) => p.ingredientId === proposal.ingredientId
                );
                const minOrder = supPrice?.minOrderPacks ?? 1;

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
                            {option.supplierName}
                          </span>
                        </div>

                        {option.recommended ? (
                          <span className="inline-flex shrink-0 items-center rounded-md bg-[#DCEAE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F6B6F]">
                            Disarankan
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center rounded-md bg-[#EEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#526465]">
                            Minimal {minOrder} {option.packUnit}
                          </span>
                        )}
                      </div>

                      <p className="mt-3.5 text-[24px] font-bold tracking-tight text-[#102A2C] tabular-nums">
                        {formatRupiah(option.totalCost)}
                      </p>

                      <p className="mt-2 text-[13px] leading-relaxed text-[#526465]">
                        {option.reason}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Inline substitute strip */}
            {proposal.substitute && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#EEF2F2] px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[#102A2C]">
                    {proposal.substitute.ingredientName} bisa dipakai sambil
                    menunggu
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#526465]">
                    {substituteIngredient
                      ? `Sisa ${formatNumber(substituteIngredient.currentStock)} ${substituteIngredient.unit}. ${proposal.substitute.note}`
                      : proposal.substitute.note}
                  </p>
                </div>
                <span className="shrink-0 text-[12px] font-medium text-[#526465]">
                  Pengganti
                </span>
              </div>
            )}

            {/* Action row (no border-t) */}
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[12px] text-[#526465]">
                {selectedOption && !selectedOption.recommended && recommendedOption
                  ? `Draf ke ${recommendedOption.supplierName} akan ditolak dan diganti.`
                  : recommendedOption
                    ? `Draf pesanan ke ${recommendedOption.supplierName} sudah disiapkan.`
                    : "Draf bisa diubah atau ditolak sebelum dikirim ke WhatsApp."}
              </p>

              <button
                type="button"
                onClick={handlePrimaryAction}
                disabled={!selectedOption}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
              >
                {selectedOption && !selectedOption.recommended
                  ? `Ganti ke ${selectedOption.supplierName}`
                  : "Periksa draf pesanan"}
              </button>
            </div>
          </section>

          {/* Balasan Pemasok card */}
          {proposal.supplierMessage && (
            <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
              <h2 className="text-[14px] font-semibold text-[#102A2C]">
                Balasan {sourceSupplierName}
              </h2>
              <div className="mt-3 rounded-xl bg-[#F7FAFA] px-4 py-3 text-[13px] leading-relaxed text-[#102A2C]">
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

            <ol className="mt-4 space-y-3.5">
              {timelineSteps.map((step) => (
                <li key={step.title} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] text-white">
                    <Check className="size-3 stroke-[3]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#102A2C]">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#526465]">
                      {step.result}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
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
              Ganti ke {selectedOption?.supplierName}?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#526465]">
              Draf ke {recommendedOption?.supplierName} ditolak, lalu draf baru
              ke {selectedOption?.supplierName} dibuat.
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
                    dibanding {recommendedOption?.supplierName}.
                  </p>
                )}
                {selectedOption.wasteAmount > 0 && (
                  <p className="tabular-nums">
                    Sekitar{" "}
                    <strong>
                      {formatNumber(selectedOption.wasteAmount)}{" "}
                      {selectedOption.wasteUnit}
                    </strong>{" "}
                    berisiko terbuang basi sebelum habis terpakai.
                  </p>
                )}
                {extraCostVsRecommended <= 0 &&
                  selectedOption.wasteAmount === 0 && (
                    <p>
                      Pastikan syarat minimal pesanan dan jadwal kirim{" "}
                      {selectedOption.supplierName} sesuai kebutuhan Anda.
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
              onClick={() => {
                setConfirmSwitchOpen(false);
                if (selectedOption) {
                  proceedToDraft(selectedOption);
                }
              }}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Ganti ke {selectedOption?.supplierName}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
