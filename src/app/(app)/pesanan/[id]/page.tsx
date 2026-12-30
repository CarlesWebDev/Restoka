"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import {
  useRestokaStore,
  formatNumber,
  formatRupiah,
  type PurchaseOrderStatus,
} from "@/lib/mock-store";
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

function getStatusMeta(status: PurchaseOrderStatus) {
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

function formatWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62") && digits.length >= 11) {
    const rest = digits.slice(2);
    return `+62 ${rest.slice(0, 3)} ${rest.slice(3, 7)} ${rest.slice(7)}`.trim();
  }
  return raw.startsWith("+") ? raw : `+${digits}`;
}

export default function PesananDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const order = useRestokaStore((s) =>
    s.purchaseOrders.find((po) => po.id === params.id)
  );
  const ingredients = useRestokaStore((s) => s.ingredients);
  const purchaseOrders = useRestokaStore((s) => s.purchaseOrders);
  const proposals = useRestokaStore((s) => s.proposals);
  const updateOrder = useRestokaStore((s) => s.updateOrder);
  const approveOrder = useRestokaStore((s) => s.approveOrder);
  const rejectOrder = useRestokaStore((s) => s.rejectOrder);
  const sendOrder = useRestokaStore((s) => s.sendOrder);
  const markOrderOutOfStock = useRestokaStore((s) => s.markOrderOutOfStock);

  const [editModalOpen, setEditModalOpen] = React.useState(false);
  const [rejectModalOpen, setRejectModalOpen] = React.useState(false);
  const [oosModalOpen, setOosModalOpen] = React.useState(false);

  const [draftPacks, setDraftPacks] = React.useState<string>(() =>
    order ? String(order.packs) : "1"
  );
  const [draftNote, setDraftNote] = React.useState<string>("");
  const [supplierNote, setSupplierNote] = React.useState<string>(
    () => order?.note ?? "Kirim sebelum jam 9 pagi"
  );
  const [oosMessage, setOosMessage] = React.useState<string>("");

  function openEditModal() {
    if (!order) return;
    setDraftPacks(String(order.packs));
    setDraftNote(supplierNote);
    setEditModalOpen(true);
  }

  if (!order) {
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

  const statusMeta = getStatusMeta(order.status);
  const subtotal = order.packs * order.unitPrice;
  const ingredientUnit =
    ingredients.find((i) => i.id === order.ingredientId)?.unit ?? "";

  const replacementProposal = proposals.find(
    (p) => p.replacesOrderId === order.id
  );
  const replacementOrder = purchaseOrders.find(
    (po) => po.replacesOrderId === order.id
  );
  const replacedOrder = order.replacesOrderId
    ? purchaseOrders.find((po) => po.id === order.replacesOrderId)
    : undefined;

  const headerSubtitle = order.replacesOrderId
    ? `Menggantikan pesanan ke ${replacedOrder?.supplierName ?? "Pemasok C"} yang stoknya habis`
    : order.status === "sent"
      ? formatWhatsappNumber(order.supplierWhatsapp)
      : order.createdAt;

  function handleSaveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!order) return;
    const parsedPacks = Number.parseInt(draftPacks, 10);
    if (!Number.isFinite(parsedPacks) || parsedPacks <= 0) {
      toast.error("Jumlah pak harus lebih dari 0.");
      return;
    }
    const trimmedNote = draftNote.trim();
    updateOrder(order.id, { packs: parsedPacks, note: trimmedNote });
    setSupplierNote(trimmedNote);
    setEditModalOpen(false);
    toast.success("Pesanan berhasil diperbarui.");
  }

  function handleApprove() {
    if (!order) return;
    approveOrder(order.id);
    toast.success("Pesanan disetujui. Siap dikirim lewat WhatsApp.");
  }

  function handleSendWhatsapp() {
    if (!order) return;
    const waUrl = sendOrder(order.id);
    toast.success("Pesanan ditandai terkirim.", {
      description: "Membuka pesan WhatsApp ke pemasok.",
    });
    if (waUrl) {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }
  }

  function handleConfirmReject() {
    if (!order) return;
    rejectOrder(order.id);
    setRejectModalOpen(false);
    toast.info("Pesanan ditolak.");
  }

  function handleMarkOutOfStock(event: React.FormEvent) {
    event.preventDefault();
    if (!order) return;
    const createdProposal = markOrderOutOfStock(order.id, oosMessage);
    setOosModalOpen(false);
    setOosMessage("");
    if (createdProposal) {
      toast.success("Stok habis dicatat. Usulan pemasok pengganti siap.");
      router.push(`/usulan/${createdProposal.id}`);
    } else {
      toast.info("Pesanan ditandai stok habis.");
    }
  }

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
            ? (order.approvedAt ?? "28 Des 2026, 09.20")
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
              ? (order.sentAt ?? "28 Des 2026, 09.25")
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
      {/* Full-width mint banner when sent */}
      {order.status === "sent" && (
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
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={handleApprove}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
                >
                  Setujui
                </button>
              </>
            )}

            {order.status === "approved" && (
              <>
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
                >
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={handleSendWhatsapp}
                  className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
                >
                  Kirim lewat WhatsApp
                </button>
              </>
            )}

            {order.status === "sent" && (
              <button
                type="button"
                onClick={() => setOosModalOpen(true)}
                className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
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
              {order.outOfStockNote && (
                <p className="mt-0.5 text-[12px] text-[#A63817]">
                  {order.outOfStockNote}
                </p>
              )}
            </div>
            <Link
              href={
                replacementProposal
                  ? `/usulan/${replacementProposal.id}`
                  : "/usulan"
              }
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
            >
              {replacementProposal ? "Lihat usulan pengganti" : "Buka Usulan"}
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
                {order.outOfStockNote ??
                  "Pengadaan dialihkan ke pemasok pengganti."}
              </p>
            </div>
            {replacementOrder && (
              <Link
                href={`/pesanan/${replacementOrder.id}`}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7]"
              >
                Lihat pesanan pengganti
              </Link>
            )}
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
                  <TableRow className="border-b border-[#DCE4E3] hover:bg-transparent">
                    <TableCell className="pl-0 py-4 text-left text-[13px] font-semibold text-[#102A2C]">
                      {order.ingredientName}
                    </TableCell>
                    <TableCell className="py-4 text-left text-[13px] text-[#526465] tabular-nums whitespace-nowrap">
                      {order.packs} {order.packUnit} x{" "}
                      {formatNumber(order.packSize)}
                      {ingredientUnit ? ` ${ingredientUnit}` : ""}
                    </TableCell>
                    <TableCell className="py-4 text-left text-[13px] text-[#526465] tabular-nums whitespace-nowrap">
                      {formatRupiah(order.unitPrice)}
                    </TableCell>
                    <TableCell className="pr-0 py-4 text-left text-[13px] font-semibold text-[#102A2C] tabular-nums whitespace-nowrap">
                      {formatRupiah(subtotal)}
                    </TableCell>
                  </TableRow>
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
              {supplierNote || "Tidak ada catatan tambahan untuk pemasok."}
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
          <form onSubmit={handleSaveEdit}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
                Ubah pesanan
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Harga dan pemasok tidak bisa diubah di sini.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4 space-y-4">
              <div>
                <label
                  htmlFor="edit-order-packs"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Jumlah {order.ingredientName} ({order.packUnit})
                </label>
                <Input
                  id="edit-order-packs"
                  type="number"
                  min={1}
                  value={draftPacks}
                  onChange={(e) => setDraftPacks(e.target.value)}
                  className="h-10 rounded-xl border-[#DCE4E3] bg-white tabular-nums"
                />
              </div>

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
                onClick={() => setEditModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
              >
                Simpan perubahan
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
              onClick={() => setRejectModalOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmReject}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#C9461F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#B23B18]"
            >
              Tolak pesanan
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 12h Modal: Tandai stok habis */}
      <Dialog open={oosModalOpen} onOpenChange={setOosModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleMarkOutOfStock}>
            <DialogHeader>
              <DialogTitle className="text-[16px] font-bold text-[#102A2C]">
                Tandai stok habis
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Restoka akan mencari pengganti selain {order.supplierName}.
              </DialogDescription>
            </DialogHeader>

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

            <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setOosModalOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#E2E8E8]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0B5558]"
              >
                Tandai habis & cari pengganti
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
