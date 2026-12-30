"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Bell, Check, Loader2 } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatDateTime,
  formatNumber,
  formatPhoneDisplay,
  formatRupiah,
  notifyShellRefresh,
  setBreadcrumbDetail,
  streamAgentRun,
  type ApiOrderStatus,
  type ApiPurchaseOrder,
  type ApiSupplier,
} from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DetailPageSkeleton } from "@/components/restoka/page-skeletons";

function getStatusMeta(status: ApiOrderStatus) {
  switch (status) {
    case "draft":
      return {
        label: "Draf",
        badgeClass: "bg-[#EEF2F2] text-[#526465]",
      };
    case "approved":
      return {
        label: "Disetujui",
        badgeClass: "bg-[#DCEAE8] text-[#0F6B6F]",
      };
    case "sent":
      return {
        label: "Terkirim",
        badgeClass: "bg-[#0F6B6F] text-white",
      };
    case "out_of_stock":
      return {
        label: "Stok habis",
        badgeClass: "bg-[#FDECE7] text-[#A63817]",
      };
    case "replaced":
      return {
        label: "Diganti",
        badgeClass: "bg-[#EEF2F2] text-[#526465]",
      };
    case "rejected":
      return {
        label: "Ditolak",
        badgeClass: "bg-[#FDECE7] text-[#A63817]",
      };
  }
}

const OOS_STEP_LABELS: Record<string, string> = {
  parse_supplier_message: "Membaca balasan pemasok",
  check_stock: "Memeriksa sisa stok",
  compare_suppliers: "Membandingkan pemasok pengganti",
  calculate_menu_impact: "Menghitung dampak ke menu",
  create_proposal: "Menyusun usulan pengganti",
  create_purchase_order_draft: "Menyiapkan draf pesanan pengganti",
};

export default function PesananDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orderId = params.id;

  const [order, setOrder] = React.useState<ApiPurchaseOrder | null>(null);
  const [suppliers, setSuppliers] = React.useState<ApiSupplier[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [conflictBanner, setConflictBanner] = React.useState(false);
  const [justSentBanner, setJustSentBanner] = React.useState(false);
  const [isMutating, setIsMutating] = React.useState(false);

  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [rejectModalOpen, setRejectModalOpen] = React.useState(false);
  const [oosModalOpen, setOosModalOpen] = React.useState(false);

  const [draftPacksMap, setDraftPacksMap] = React.useState<
    Record<string, string>
  >({});
  const [draftNote, setDraftNote] = React.useState<string>("");
  const [oosMessage, setOosMessage] = React.useState<string>("");
  const [oosRunningLabel, setOosRunningLabel] = React.useState<string | null>(
    null
  );

  const fetchOrderData = React.useCallback(async () => {
    setIsLoading(true);
    setNotFound(false);
    setLoadError(null);
    setConflictBanner(false);
    try {
      const [fetchedOrder, fetchedSuppliers] = await Promise.all([
        api.getOrder(orderId),
        api.getSuppliers(),
      ]);
      setOrder(fetchedOrder);
      setSuppliers(fetchedSuppliers);
      setBreadcrumbDetail(fetchedOrder.supplierName);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        setNotFound(true);
      } else {
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat detail pesanan."
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  React.useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const [fetchedOrder, fetchedSuppliers] = await Promise.all([
          api.getOrder(orderId),
          api.getSuppliers(),
        ]);
        if (cancelled) return;
        setOrder(fetchedOrder);
        setSuppliers(fetchedSuppliers);
        setNotFound(false);
        setLoadError(null);
        setConflictBanner(false);
        setBreadcrumbDetail(fetchedOrder.supplierName);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat detail pesanan."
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
  }, [orderId]);

  function handleActionError(err: unknown, fallbackMessage: string) {
    if (
      err instanceof ApiClientError &&
      (err.status === 409 ||
        err.code === "ORDER_CHANGED" ||
        err.code === "ORDER_STATUS_INVALID")
    ) {
      setConflictBanner(true);
      setEditModalOpen(false);
      setRejectModalOpen(false);
      setOosModalOpen(false);
      return;
    }
    toast.error(err instanceof ApiClientError ? err.message : fallbackMessage);
  }

  function openEditModal() {
    if (!order) return;
    const nextMap: Record<string, string> = {};
    for (const item of order.items) {
      nextMap[item.ingredientId] = String(item.packs);
    }
    setDraftPacksMap(nextMap);
    setDraftNote(order.note ?? "");
    setEditModalOpen(true);
  }

  async function handleSaveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!order || isMutating) return;

    const updatedItems: { ingredientId: string; packs: number }[] = [];
    for (const item of order.items) {
      const raw = draftPacksMap[item.ingredientId] ?? String(item.packs);
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        toast.error(`Jumlah pak untuk ${item.name} harus lebih dari 0.`);
        return;
      }
      updatedItems.push({ ingredientId: item.ingredientId, packs: parsed });
    }

    setIsMutating(true);
    try {
      const trimmedNote = draftNote.trim();
      const updated = await api.updateOrder(order.id, {
        version: order.version,
        note: trimmedNote ? trimmedNote : null,
        items: updatedItems,
      });
      setOrder(updated);
      setConflictBanner(false);
      setEditModalOpen(false);
      notifyShellRefresh();
      toast.success("Pesanan berhasil diperbarui.");
    } catch (err) {
      handleActionError(err, "Gagal memperbarui pesanan.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleApprove() {
    if (!order || isMutating) return;
    setIsMutating(true);
    try {
      const updated = await api.approveOrder(order.id, order.version);
      setOrder(updated);
      setConflictBanner(false);
      notifyShellRefresh();
      toast.success("Pesanan disetujui. Siap dikirim lewat WhatsApp.");
    } catch (err) {
      handleActionError(err, "Gagal menyetujui pesanan.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSendWhatsapp() {
    if (!order || isMutating) return;
    setIsMutating(true);
    try {
      const { order: updated, whatsappUrl } = await api.sendOrder(
        order.id,
        order.version
      );
      setOrder(updated);
      setConflictBanner(false);
      setJustSentBanner(true);
      notifyShellRefresh();
      toast.success("Pesanan ditandai terkirim.", {
        description: "Membuka pesan WhatsApp ke pemasok.",
      });
      if (whatsappUrl) {
        window.open(whatsappUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      handleActionError(err, "Gagal mengirim pesanan lewat WhatsApp.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleConfirmReject() {
    if (!order || isMutating) return;
    setIsMutating(true);
    try {
      const updated = await api.rejectOrder(order.id, order.version);
      setOrder(updated);
      setConflictBanner(false);
      setRejectModalOpen(false);
      notifyShellRefresh();
      toast.info("Pesanan ditolak.");
    } catch (err) {
      handleActionError(err, "Gagal menolak pesanan.");
    } finally {
      setIsMutating(false);
    }
  }

  async function handleMarkOutOfStock(event: React.FormEvent) {
    event.preventDefault();
    if (!order || isMutating) return;

    setIsMutating(true);
    setOosRunningLabel("Mencatat stok habis...");

    let markedOrder: ApiPurchaseOrder;
    try {
      markedOrder = await api.markOrderOutOfStock(order.id, order.version);
      setOrder(markedOrder);
      setConflictBanner(false);
      notifyShellRefresh();
    } catch (err) {
      setIsMutating(false);
      setOosRunningLabel(null);
      handleActionError(err, "Gagal menandai stok habis.");
      return;
    }

    setOosRunningLabel("Restoka sedang mencari pemasok pengganti...");
    try {
      const trimmedMsg = oosMessage.trim();
      const result = await streamAgentRun(
        {
          sourceOrderId: markedOrder.id,
          excludeSupplierId: markedOrder.supplierId,
          supplierMessage: trimmedMsg || undefined,
        },
        (evt) => {
          if (evt.event === "step") {
            const label =
              OOS_STEP_LABELS[evt.data.tool] ??
              evt.data.tool.replaceAll("_", " ");
            setOosRunningLabel(`${label}...`);
          }
        }
      );

      setOosModalOpen(false);
      setOosMessage("");
      setOosRunningLabel(null);
      notifyShellRefresh();

      if (result.proposalId) {
        toast.success("Stok habis dicatat. Usulan pemasok pengganti siap.");
        router.push(`/usulan/${result.proposalId}`);
      } else {
        toast.info(result.summary || "Pesanan ditandai stok habis.");
      }
    } catch (err) {
      setOosModalOpen(false);
      setOosMessage("");
      setOosRunningLabel(null);
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Stok habis dicatat, tetapi gagal mencari pengganti otomatis."
      );
    } finally {
      setIsMutating(false);
    }
  }

  if (isLoading) {
    return <DetailPageSkeleton />;
  }

  if (notFound || (!order && !loadError)) {
    return (
      <div className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-10 text-center">
        <h1 className="text-[18px] font-bold text-[#102A2C]">
          Pesanan tidak ditemukan
        </h1>
        <p className="mt-1.5 text-[13px] text-[#526465]">
          Pesanan yang Anda cari mungkin sudah tidak tersedia di daftar saat
          ini.
        </p>
        <div className="mt-5 flex justify-center">
          <Link
            href="/pesanan"
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
          >
            Kembali ke Pesanan
          </Link>
        </div>
      </div>
    );
  }

  if (loadError || !order) {
    return (
      <div className="rounded-2xl border border-[#F4C9BC] bg-white px-6 py-10 text-center">
        <h1 className="text-[16px] font-bold text-[#A63817]">
          Gagal memuat detail pesanan
        </h1>
        <p className="mt-1.5 text-[13px] text-[#526465]">
          {loadError ?? "Terjadi kesalahan."}
        </p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link
            href="/pesanan"
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] hover:bg-[#E2E8E8]"
          >
            Kembali ke Pesanan
          </Link>
          <button
            type="button"
            onClick={() => void fetchOrderData()}
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
          >
            Muat ulang
          </button>
        </div>
      </div>
    );
  }

  const statusMeta = getStatusMeta(order.status);
  const supplier = suppliers.find((s) => s.id === order.supplierId);
  const headerSubtitle = order.replacesOrderId
    ? "Pesanan pengganti untuk pemasok yang stoknya habis"
    : supplier?.phone
      ? formatPhoneDisplay(supplier.phone)
      : `Versi #${order.version}`;

  const step1Done = true;
  const step2Done =
    order.status === "approved" ||
    order.status === "sent" ||
    order.status === "out_of_stock" ||
    order.status === "replaced";
  const step3Done =
    order.status === "sent" ||
    order.status === "out_of_stock" ||
    order.status === "replaced";

  const stepperItems = [
    {
      title: "Draf dibuat",
      subtitle: "Dari usulan Restoka",
      done: step1Done,
    },
    {
      title: "Disetujui",
      subtitle:
        order.status === "rejected"
          ? "Pesanan ditolak"
          : step2Done
            ? formatDateTime(order.approvedAt)
            : "Menunggu Anda",
      done: step2Done,
    },
    {
      title: "Dikirim",
      subtitle:
        order.status === "out_of_stock"
          ? "Pemasok kehabisan stok"
          : order.status === "replaced"
            ? "Digantikan pesanan baru"
            : step3Done
              ? formatDateTime(order.sentAt)
              : "Lewat WhatsApp Anda",
      done: step3Done,
    },
  ];

  function getNextStepCopy() {
    switch (order?.status) {
      case "draft":
        return "Periksa jumlah dan harganya, lalu setujui. Pesanan belum terkirim sebelum Anda mengirimnya sendiri.";
      case "approved":
        return "WhatsApp akan terbuka dengan pesan yang sudah terisi. Anda yang menekan kirim. Kalau diubah, pesanan kembali menjadi draf.";
      case "sent":
        return "Kalau pemasok membalas bahwa barangnya kosong, tandai stok habis. Restoka akan mencari penggantinya.";
      case "out_of_stock":
        return "Restoka sudah menyiapkan perbandingan pemasok alternatif agar operasional usaha tidak terganggu.";
      case "replaced":
        return "Pesanan ini sudah diganti dengan pemasok lain. Pantau pengiriman pada pesanan penggantinya.";
      case "rejected":
        return "Pesanan ini tidak dikirim ke pemasok. Anda bisa membuka Usulan kapan saja jika perlu membuat pesanan baru.";
      default:
        return "";
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* 12l Optimistic lock 409 conflict banner */}
      {conflictBanner && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F4C9BC] bg-[#FDECE7] px-4 py-3 text-[13px] font-medium text-[#A63817]"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="size-4 shrink-0 text-[#A63817]" />
            <span>
              Pesanan berubah saat dibuka. Muat ulang untuk melihat versi
              terbaru.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void fetchOrderData()}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
          >
            Muat ulang pesanan
          </button>
        </div>
      )}

      {/* 12g Full-width mint banner when sent */}
      {(justSentBanner || order.status === "sent") && (
        <div className="rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]">
          ✓ WhatsApp sudah dibuka. Pastikan pesannya terkirim ke{" "}
          {order.supplierName}.
        </div>
      )}

      {/* Full-width Header Card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span
              className={cn(
                "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                statusMeta.badgeClass
              )}
            >
              {statusMeta.label}
            </span>
            <h1 className="mt-2 text-[20px] font-bold tracking-tight text-[#102A2C]">
              Pesanan ke {order.supplierName}
            </h1>
            <p className="mt-1 text-[13px] text-[#526465] tabular-nums">
              {headerSubtitle}
            </p>
          </div>

          {/* Text-only pills */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {order.status === "draft" && (
              <>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8] disabled:opacity-60"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={openEditModal}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7] disabled:opacity-60"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleApprove()}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
                >
                  Setujui
                </button>
              </>
            )}

            {order.status === "approved" && (
              <>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7] disabled:opacity-60"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={openEditModal}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7] disabled:opacity-60"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handleSendWhatsapp()}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
                >
                  Kirim lewat WhatsApp
                </button>
              </>
            )}

            {order.status === "sent" && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setOosModalOpen(true)}
                className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7] disabled:opacity-60"
              >
                Tandai stok habis
              </button>
            )}
          </div>
        </div>

        {/* Status callout for out_of_stock / replaced / rejected */}
        {order.status === "out_of_stock" && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#FDECE7] px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#A63817]">
                Stok habis di {order.supplierName}
              </p>
              <p className="mt-0.5 text-[12px] text-[#A63817]">
                Buka Usulan untuk memeriksa perbandingan pemasok pengganti.
              </p>
            </div>
            <Link
              href="/usulan"
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              Buka Usulan
            </Link>
          </div>
        )}

        {order.status === "replaced" && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#EEF2F2] px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#102A2C]">
                Pesanan ini telah diganti
              </p>
              <p className="mt-0.5 text-[12px] text-[#526465]">
                Pengadaan dialihkan ke pemasok pengganti.
              </p>
            </div>
            <Link
              href="/pesanan"
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
            >
              Lihat semua pesanan
            </Link>
          </div>
        )}

        {order.status === "rejected" && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#FDECE7] px-4 py-3">
            <div>
              <p className="text-[13px] font-semibold text-[#A63817]">
                Pesanan ini ditolak
              </p>
              <p className="mt-0.5 text-[12px] text-[#A63817]">
                Draf dibatalkan dan tidak dikirim ke {order.supplierName}.
              </p>
            </div>
            <Link
              href="/usulan"
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
            >
              Lihat usulan lain
            </Link>
          </div>
        )}
      </section>

      {/* 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          {/* Rincian card */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-[15px] font-semibold text-[#102A2C]">
              Rincian
            </h2>

            <div className="mt-4 overflow-x-auto">
              <Table>
                <TableHeader className="bg-white">
                  <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                    <TableHead className="pl-0 text-left text-[12px] font-semibold text-[#526465]">
                      Barang
                    </TableHead>
                    <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                      Jumlah
                    </TableHead>
                    <TableHead className="text-left text-[12px] font-semibold text-[#526465]">
                      Harga per pak
                    </TableHead>
                    <TableHead className="pr-0 text-left text-[12px] font-semibold text-[#526465]">
                      Subtotal
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {order.items.map((item) => (
                    <TableRow
                      key={item.ingredientId}
                      className="border-b border-[#DCE4E3] hover:bg-transparent"
                    >
                      <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C]">
                        {item.name}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] text-[#526465] tabular-nums whitespace-nowrap">
                        {item.packs} pak x {formatNumber(item.packSize)}{" "}
                        {item.uom}
                      </TableCell>
                      <TableCell className="py-4 text-left text-[13px] text-[#526465] tabular-nums whitespace-nowrap">
                        {formatRupiah(item.pricePerPack)}
                      </TableCell>
                      <TableCell className="pr-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] tabular-nums whitespace-nowrap">
                        {formatRupiah(item.packs * item.pricePerPack)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Pure white footer */}
            <div className="mt-4 bg-white space-y-2.5">
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-[#526465]">Ongkos kirim</span>
                <span className="font-medium text-[#102A2C] tabular-nums">
                  {formatRupiah(order.shippingCost)}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="text-[14px] font-semibold text-[#102A2C]">
                  Total
                </span>
                <span className="text-[24px] font-bold text-[#102A2C] tabular-nums">
                  {formatRupiah(order.totalCost)}
                </span>
              </div>
            </div>
          </section>

          {/* Catatan untuk pemasok */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-[14px] font-semibold text-[#102A2C]">
              Catatan untuk pemasok
            </h2>
            <p className="mt-2 text-[13px] text-[#526465]">
              {order.note || "Tidak ada catatan tambahan untuk pemasok."}
            </p>
          </section>
        </div>

        {/* Right column */}
        <aside className="lg:col-span-4 flex flex-col gap-5">
          {/* Perjalanan pesanan */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-[14px] font-semibold text-[#102A2C]">
              Perjalanan pesanan
            </h2>

            <ol className="mt-4 space-y-3.5">
              {stepperItems.map((step) => (
                <li key={step.title} className="flex items-start gap-3">
                  {step.done ? (
                    <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] text-white">
                      <Check className="size-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="mt-0.5 size-5 shrink-0 rounded-full border-2 border-[#DCE4E3] bg-white" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={cn(
                        "text-[13px] font-semibold",
                        step.done ? "text-[#102A2C]" : "text-[#526465]"
                      )}
                    >
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#526465] tabular-nums">
                      {step.subtitle}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Langkah berikutnya */}
          <section className="rounded-2xl border border-[#DCE4E3] bg-white p-6">
            <h2 className="text-[14px] font-semibold text-[#102A2C]">
              Langkah berikutnya
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[#526465]">
              {getNextStepCopy()}
            </p>
          </section>
        </aside>
      </div>

      {/* 12d Modal: Ubah pesanan */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={(e) => void handleSaveEdit(e)}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
                Ubah pesanan
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Harga dan pemasok tidak bisa diubah di sini.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              {order.items.map((item) => (
                <div key={item.ingredientId}>
                  <label
                    htmlFor={`edit-order-packs-${item.ingredientId}`}
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Jumlah {item.name} (pak)
                  </label>
                  <Input
                    id={`edit-order-packs-${item.ingredientId}`}
                    type="number"
                    min={1}
                    value={
                      draftPacksMap[item.ingredientId] ?? String(item.packs)
                    }
                    onChange={(e) =>
                      setDraftPacksMap((prev) => ({
                        ...prev,
                        [item.ingredientId]: e.target.value,
                      }))
                    }
                    className="h-10 rounded-xl border-[#DCE4E3] bg-white tabular-nums"
                  />
                </div>
              ))}

              <div>
                <label
                  htmlFor="edit-order-note"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Catatan untuk pemasok
                </label>
                <Input
                  id="edit-order-note"
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="Kirim sebelum jam 9 pagi"
                  className="h-10 rounded-xl border-[#DCE4E3] bg-white text-[13px]"
                />
              </div>
            </div>

            <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setEditModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8] disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
              >
                {isMutating ? "Menyimpan..." : "Simpan perubahan"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 12e Modal: Tolak pesanan */}
      <Dialog open={rejectModalOpen} onOpenChange={setRejectModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <DialogHeader>
            <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
              Tolak pesanan ini?
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#526465]">
              Pesanan ke {order.supplierName} tidak bisa dipakai lagi setelah
              ditolak.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 bg-[#EEF2F2] rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#334849]">
            <Bell className="size-4 shrink-0 text-[#526465]" />
            <span>Anda masih bisa memilih pemasok lain dari usulannya.</span>
          </div>

          <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isMutating}
              onClick={() => setRejectModalOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8] disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isMutating}
              onClick={() => void handleConfirmReject()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#C9461F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#B23B18] disabled:opacity-60"
            >
              {isMutating ? "Menolak..." : "Tolak pesanan"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 12h Modal: Tandai stok habis */}
      <Dialog
        open={oosModalOpen}
        onOpenChange={(open) => {
          if (!isMutating) setOosModalOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={(e) => void handleMarkOutOfStock(e)}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
                Tandai stok habis
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Restoka akan mencari pengganti selain {order.supplierName}.
              </DialogDescription>
            </DialogHeader>

            {oosRunningLabel ? (
              <div className="my-5 flex items-center gap-3 rounded-xl bg-[#F4F7F7] px-4 py-3.5 text-[13px] font-medium text-[#102A2C]">
                <Loader2 className="size-4 shrink-0 animate-spin text-[#0F6B6F]" />
                <span>{oosRunningLabel}</span>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <label
                  htmlFor="oos-reply-textarea"
                  className="block text-[13px] font-medium text-[#102A2C]"
                >
                  Balasan pemasok (boleh kosong)
                </label>
                <Textarea
                  id="oos-reply-textarea"
                  rows={4}
                  value={oosMessage}
                  onChange={(e) => setOosMessage(e.target.value)}
                  placeholder='Contoh: "Maaf kak, susu UHT lagi kosong sampai minggu depan."'
                  className="rounded-xl border-[#DCE4E3] bg-white text-[13px]"
                  autoFocus
                />
              </div>
            )}

            <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setOosModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8] disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558] disabled:opacity-60"
              >
                {isMutating
                  ? "Mencari pengganti..."
                  : "Tandai habis & cari pengganti"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
