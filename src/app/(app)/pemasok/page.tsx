"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatPhoneDisplay,
  formatRupiah,
  notifyShellRefresh,
  type ApiSupplier,
} from "@/lib/api-client";
import { Input } from "@/components/ui/input";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function PemasokPage() {
  const [suppliers, setSuppliers] = React.useState<ApiSupplier[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [modalMode, setModalMode] = React.useState<"add" | "edit" | null>(null);
  const [editingSupplier, setEditingSupplier] =
    React.useState<ApiSupplier | null>(null);
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [shippingCost, setShippingCost] = React.useState("0");
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    api
      .getSuppliers()
      .then((data) => {
        if (!cancelled) {
          setSuppliers(data);
          setLoadError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal memuat daftar pemasok. Silakan coba lagi."
          );
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  function handleRetry() {
    setLoading(true);
    setLoadError(null);
    setReloadTick((n) => n + 1);
  }

  function openAddModal() {
    setModalMode("add");
    setEditingSupplier(null);
    setName("");
    setPhone("");
    setShippingCost("0");
    setNameError(null);
    setFormError(null);
  }

  function closeModal() {
    if (submitting) return;
    setModalMode(null);
    setEditingSupplier(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const cleanedName = name.trim();
    if (!cleanedName) {
      setNameError("Nama pemasok wajib diisi.");
      return;
    }

    const cleanedPhone = phone.trim();
    if (!cleanedPhone) {
      setFormError("Nomor WhatsApp pemasok wajib diisi.");
      return;
    }

    const shippingNum = Number(shippingCost);
    if (
      shippingCost.trim() === "" ||
      Number.isNaN(shippingNum) ||
      shippingNum < 0
    ) {
      setFormError("Ongkos kirim harus berupa angka 0 atau lebih.");
      return;
    }

    setSubmitting(true);
    setNameError(null);
    setFormError(null);

    try {
      if (modalMode === "add") {
        await api.createSupplier({
          name: cleanedName,
          phone: cleanedPhone,
          shippingCost: Math.round(shippingNum),
        });
        toast.success(`Pemasok "${cleanedName}" berhasil ditambahkan.`);
      } else if (modalMode === "edit" && editingSupplier) {
        await api.updateSupplier(editingSupplier.id, {
          name: cleanedName,
          phone: cleanedPhone,
          shippingCost: Math.round(shippingNum),
        });
        toast.success(`Data pemasok "${cleanedName}" diperbarui.`);
      }

      const fresh = await api.getSuppliers();
      setSuppliers(fresh);
      notifyShellRefresh();
      setModalMode(null);
      setEditingSupplier(null);
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        (err.status === 409 || err.code === "NAME_TAKEN")
      ) {
        setNameError("Nama pemasok sudah dipakai");
      } else {
        setFormError(
          err instanceof Error
            ? err.message
            : "Gagal menyimpan pemasok. Silakan coba lagi."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <TablePageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold leading-tight text-[#102A2C]">
              Pemasok
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Tempat Anda membeli barang. Restoka membandingkan harga, ongkir,
              dan minimal pesannya.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-9 self-start items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] sm:self-auto"
          >
            Tambah pemasok
          </button>
        </div>
      </section>

      {/* Main white rounded card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        {loadError ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Gagal memuat daftar pemasok
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              {loadError}
            </p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Coba lagi
            </button>
          </div>
        ) : suppliers.length === 0 ? (
          /* 08b Empty state */
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Belum ada pemasok terdaftar
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Tambahkan pemasok langganan Anda beserta ongkirnya agar Restoka
              bisa membandingkan harga terbaik.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Tambah pemasok
            </button>
          </div>
        ) : (
          /* 08a Table */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DCE4E3] bg-white text-[12px] font-semibold text-[#526465]">
                  <th className="py-3 pr-4 text-left font-semibold">Nama</th>
                  <th className="px-4 py-3 text-left font-semibold">
                    WhatsApp
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Barang yang dijual
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">Ongkir</th>
                  <th className="py-3 pl-4 text-right font-semibold">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4E3]">
                {suppliers.map((supplier) => {
                  const itemNames =
                    supplier.prices.length === 0
                      ? "Belum ada"
                      : supplier.prices
                          .map((p) => p.ingredientName || "Barang")
                          .join(", ");

                  return (
                    <tr
                      key={supplier.id}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C]">
                        {supplier.name}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465] tabular-nums">
                        {formatPhoneDisplay(supplier.phone)}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465]">
                        {itemNames}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#102A2C] tabular-nums">
                        {supplier.shippingCost === 0
                          ? "Rp0"
                          : formatRupiah(supplier.shippingCost)}
                      </td>

                      <td className="py-3.5 pl-4 align-middle text-right">
                        <Link
                          href={`/pemasok/${supplier.id}`}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
                        >
                          Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 08c / 08d / 08i Tambah & Ubah pemasok Dialog */}
      <Dialog
        open={modalMode !== null}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                {modalMode === "edit" ? "Ubah pemasok" : "Tambah pemasok"}
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                {modalMode === "edit"
                  ? "Perubahan berlaku untuk pesanan berikutnya."
                  : "Harga per barang diisi setelah pemasok tersimpan."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="pemasok-nama"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nama pemasok
                </label>
                <Input
                  id="pemasok-nama"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Pemasok B"
                  aria-invalid={nameError === "Nama pemasok sudah dipakai"}
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px]"
                  autoFocus
                />
                {nameError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-[12px] font-medium text-[#A63817]"
                  >
                    {nameError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="pemasok-wa"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nomor WhatsApp
                </label>
                <Input
                  id="pemasok-wa"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="0812-3456-7890"
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                  required
                />
                <p className="mt-1.5 text-[12px] text-[#526465]">
                  Dipakai untuk membuka pesanan di WhatsApp.
                </p>
              </div>

              <div>
                <label
                  htmlFor="pemasok-ongkir"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Ongkos kirim
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#526465]">
                    Rp
                  </span>
                  <Input
                    id="pemasok-ongkir"
                    type="number"
                    min="0"
                    value={shippingCost}
                    onChange={(e) => {
                      setShippingCost(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="15000"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white pl-9 text-[13px] tabular-nums"
                    required
                  />
                </div>
                <p className="mt-1.5 text-[12px] text-[#526465]">
                  Isi 0 kalau gratis.
                </p>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-[12px] font-medium text-[#A63817]"
                >
                  {formError}
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] disabled:opacity-50"
              >
                {submitting
                  ? "Menyimpan..."
                  : modalMode === "edit"
                    ? "Simpan perubahan"
                    : "Simpan pemasok"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
