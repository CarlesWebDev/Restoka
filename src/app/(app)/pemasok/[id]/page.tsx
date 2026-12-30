"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  useRestokaStore,
  formatNumber,
  formatRupiah,
  type SupplierPrice,
} from "@/lib/mock-store";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type PriceBanner =
  | { type: "saved"; itemName: string }
  | {
      type: "increased";
      itemName: string;
      oldPrice: number;
      newPrice: number;
    }
  | null;

function formatUnit(unit: string): string {
  const cleaned = unit.trim();
  if (cleaned.toLowerCase() === "pcs") return "buah";
  return cleaned;
}

function formatPhone(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length >= 9) {
    digits = `62${digits.slice(1)}`;
  }
  if (digits.startsWith("62") && digits.length >= 10) {
    const local = digits.slice(2);
    const p1 = local.slice(0, 3);
    const p2 = local.slice(3, 7);
    const p3 = local.slice(7);
    return `+62 ${p1} ${p2}${p3 ? ` ${p3}` : ""}`;
  }
  return raw;
}

export default function PemasokDetailPage() {
  const params = useParams<{ id: string }>();
  const supplierId = params?.id;

  const suppliers = useRestokaStore((s) => s.suppliers);
  const ingredients = useRestokaStore((s) => s.ingredients);
  const updateSupplier = useRestokaStore((s) => s.updateSupplier);
  const setSupplierPrice = useRestokaStore((s) => s.setSupplierPrice);

  const supplier = suppliers.find((s) => s.id === supplierId);

  const ingredientMap = React.useMemo(() => {
    const map = new Map<string, { name: string; unit: string }>();
    for (const ing of ingredients) {
      map.set(ing.id, { name: ing.name, unit: formatUnit(ing.unit) });
    }
    return map;
  }, [ingredients]);

  // Track effective dates locally when prices are updated in this session
  const [effectiveDates, setEffectiveDates] = React.useState<
    Record<string, string>
  >({});
  const [banner, setBanner] = React.useState<PriceBanner>(null);

  // Edit supplier modal
  const [editSupOpen, setEditSupOpen] = React.useState(false);
  const [supName, setSupName] = React.useState("");
  const [supWa, setSupWa] = React.useState("");
  const [supShipping, setSupShipping] = React.useState("0");
  const [supError, setSupError] = React.useState<string | null>(null);

  // 08g Set price modal
  const [priceOpen, setPriceOpen] = React.useState(false);
  const [selectedIngId, setSelectedIngId] = React.useState("");
  const [packSize, setPackSize] = React.useState("");
  const [packUnit, setPackUnit] = React.useState("pak");
  const [pricePerPack, setPricePerPack] = React.useState("");
  const [minOrderPacks, setMinOrderPacks] = React.useState("1");
  const [priceError, setPriceError] = React.useState<string | null>(null);

  if (!supplier) {
    return (
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-14 text-center">
        <h1 className="text-[16px] font-bold text-[#102A2C]">
          Pemasok tidak ditemukan
        </h1>
        <p className="mt-1 text-[13px] text-[#526465]">
          Data pemasok ini mungkin sudah berubah atau belum tersedia pada data contoh saat ini.
        </p>
        <Link
          href="/pemasok"
          className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
        >
          Kembali ke Pemasok
        </Link>
      </section>
    );
  }

  function openEditSupplierModal() {
    if (!supplier) return;
    setSupName(supplier.name);
    setSupWa(supplier.whatsapp);
    setSupShipping(String(supplier.shippingCost));
    setSupError(null);
    setEditSupOpen(true);
  }

  function handleSaveSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    const cleanedName = supName.trim();
    if (!cleanedName) {
      setSupError("Nama pemasok wajib diisi.");
      return;
    }
    const isDuplicate = suppliers.some(
      (s) =>
        s.id !== supplier.id &&
        s.name.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (isDuplicate) {
      setSupError("Nama pemasok sudah dipakai");
      return;
    }
    const cleanedWa = supWa.trim();
    if (!cleanedWa) {
      setSupError("Nomor WhatsApp wajib diisi.");
      return;
    }
    const shippingNum = Number(supShipping);
    if (Number.isNaN(shippingNum) || shippingNum < 0) {
      setSupError("Ongkos kirim harus berupa angka 0 atau lebih.");
      return;
    }

    updateSupplier(supplier.id, {
      name: cleanedName,
      whatsapp: cleanedWa,
      shippingCost: shippingNum,
    });
    setEditSupOpen(false);
    toast.success(`Data pemasok "${cleanedName}" diperbarui.`);
  }

  function hydratePriceFormForIngredient(ingId: string) {
    if (!supplier) return;
    const existing = supplier.prices.find((p) => p.ingredientId === ingId);
    setSelectedIngId(ingId);
    if (existing) {
      setPackSize(String(existing.packSize));
      setPackUnit(existing.packUnit);
      setPricePerPack(String(existing.pricePerPack));
      setMinOrderPacks(String(existing.minOrderPacks));
    } else {
      setPackSize("1000");
      setPackUnit("pak");
      setPricePerPack("");
      setMinOrderPacks("1");
    }
    setPriceError(null);
  }

  function openPriceModal(existingPrice?: SupplierPrice) {
    if (existingPrice) {
      hydratePriceFormForIngredient(existingPrice.ingredientId);
    } else if (ingredients.length > 0) {
      const pricedIds = new Set(
        supplier?.prices.map((p) => p.ingredientId) ?? []
      );
      const defaultIng =
        ingredients.find((ing) => !pricedIds.has(ing.id)) ?? ingredients[0];
      hydratePriceFormForIngredient(defaultIng.id);
    } else {
      setSelectedIngId("");
    }
    setPriceOpen(true);
  }

  function handleSavePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    if (!selectedIngId) {
      setPriceError("Pilih barang terlebih dahulu.");
      return;
    }

    const sizeNum = Number(packSize);
    const priceNum = Number(pricePerPack);
    const minOrderNum = Number(minOrderPacks);
    const cleanedPackUnit = packUnit.trim() || "pak";

    if (Number.isNaN(sizeNum) || sizeNum <= 0) {
      setPriceError("Isi per pak harus lebih dari 0.");
      return;
    }
    if (Number.isNaN(priceNum) || priceNum <= 0) {
      setPriceError("Harga per pak harus lebih dari 0.");
      return;
    }
    if (Number.isNaN(minOrderNum) || minOrderNum < 1) {
      setPriceError("Minimal pesan minimal 1 pak.");
      return;
    }

    const previous = supplier.prices.find(
      (p) => p.ingredientId === selectedIngId
    );
    const { priceIncreased } = setSupplierPrice(supplier.id, {
      ingredientId: selectedIngId,
      packSize: sizeNum,
      packUnit: cleanedPackUnit,
      pricePerPack: priceNum,
      minOrderPacks: Math.round(minOrderNum),
    });

    const todayLabel = new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    setEffectiveDates((prev) => ({ ...prev, [selectedIngId]: todayLabel }));

    const itemName = ingredientMap.get(selectedIngId)?.name ?? "Barang";
    setPriceOpen(false);

    if (priceIncreased && previous) {
      setBanner({
        type: "increased",
        itemName,
        oldPrice: previous.pricePerPack,
        newPrice: priceNum,
      });
      toast.warning(
        `Harga ${itemName} naik tersimpan. Agen AI telah membuat usulan.`
      );
    } else {
      setBanner({ type: "saved", itemName });
      toast.success(`Harga ${itemName} tersimpan.`);
    }
  }

  const selectedIngMeta = ingredientMap.get(selectedIngId);
  const selectedUomLabel = selectedIngMeta?.unit ?? "satuan";
  const defaultEffectiveDate = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="space-y-4">
      {/* 08h Success banner */}
      {banner?.type === "saved" && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]"
        >
          <span>
            ✓ Harga tersimpan — Daftar harga untuk {banner.itemName} berhasil
            diperbarui.
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="shrink-0 text-[12px] font-semibold text-[#0F6B6F] hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 08j Price Increase alert banner */}
      {banner?.type === "increased" && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl bg-[#FDECE7] px-4 py-3.5 text-[13px] text-[#A63817] sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-semibold">Harga naik tersimpan</p>
            <p className="mt-0.5 tabular-nums">
              Harga {banner.itemName} naik dari {formatRupiah(banner.oldPrice)}{" "}
              menjadi {formatRupiah(banner.newPrice)}. Restoka menyiapkan usulan
              pembanding di Agen AI.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/usulan"
              className="inline-flex h-8 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Periksa dampak di Agen AI
            </Link>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-[12px] font-semibold text-[#A63817] hover:underline"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Supplier info header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-[20px] font-bold leading-tight text-[#102A2C]">
              {supplier.name}
            </h1>
            <p className="mt-1 text-[13px] text-[#526465] tabular-nums">
              {formatPhone(supplier.whatsapp)}, ongkir{" "}
              {supplier.shippingCost === 0
                ? "Rp0"
                : formatRupiah(supplier.shippingCost)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openEditSupplierModal}
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
            >
              Ubah pemasok
            </button>
            <button
              type="button"
              onClick={() => openPriceModal()}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Tambah harga
            </button>
          </div>
        </div>
      </section>

      {/* Card 2: Harga per barang (08e / 08f) */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <h2 className="mb-4 text-[15px] font-bold text-[#102A2C]">
          Harga per barang
        </h2>

        {supplier.prices.length === 0 ? (
          /* 08e Empty state */
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <p className="text-[14px] font-semibold text-[#102A2C]">
              Belum ada harga barang untuk pemasok ini
            </p>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Tambahkan isi kemasan, harga per pak, dan minimal pesan agar pemasok ini ikut dibandingkan saat belanja.
            </p>
            <button
              type="button"
              onClick={() => openPriceModal()}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Tambah harga
            </button>
          </div>
        ) : (
          /* 08f Price table */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DCE4E3] bg-white text-[12px] font-semibold text-[#526465]">
                  <th className="py-3 pr-4 text-left font-semibold">Barang</th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Isi per pak
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Harga per pak
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Minimal pesan
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Berlaku sejak
                  </th>
                  <th className="py-3 pl-4 text-right font-semibold">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4E3]">
                {supplier.prices.map((price) => {
                  const meta = ingredientMap.get(price.ingredientId);
                  return (
                    <tr
                      key={price.ingredientId}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C]">
                        {meta?.name ?? "Barang terhapus"}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#102A2C] tabular-nums">
                        {formatNumber(price.packSize)} {meta?.unit ?? ""}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] font-medium text-[#102A2C] tabular-nums">
                        {formatRupiah(price.pricePerPack)}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465] tabular-nums">
                        {formatNumber(price.minOrderPacks)} {price.packUnit}
                      </td>

                      <td
                        suppressHydrationWarning
                        className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465] tabular-nums"
                      >
                        {effectiveDates[price.ingredientId] ??
                          defaultEffectiveDate}
                      </td>

                      <td className="py-3.5 pl-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => openPriceModal(price)}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
                        >
                          Ubah harga
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 08g Tambah / Ubah harga Dialog */}
      <Dialog open={priceOpen} onOpenChange={setPriceOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleSavePrice} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                Harga di {supplier.name}
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Harga baru dipakai untuk usulan berikutnya.
              </DialogDescription>
            </DialogHeader>

            {ingredients.length === 0 ? (
              <div className="rounded-xl border border-[#DCE4E3] bg-[#F9FBFA] p-4 text-[13px] text-[#526465]">
                Belum ada barang di stok.{" "}
                <Link
                  href="/stok?tambah=1"
                  className="font-semibold text-[#0F6B6F] underline underline-offset-2"
                >
                  Tambah barang dulu
                </Link>{" "}
                sebelum mengatur harga pemasok.
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="harga-barang"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Barang
                  </label>
                  <select
                    id="harga-barang"
                    value={selectedIngId}
                    onChange={(e) =>
                      hydratePriceFormForIngredient(e.target.value)
                    }
                    className="h-10 w-full rounded-lg border border-[#DCE4E3] bg-white px-3 text-[13px] text-[#102A2C] outline-none focus:border-[#0F6B6F]"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="harga-pack-size"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Isi per pak ({selectedUomLabel})
                  </label>
                  <Input
                    id="harga-pack-size"
                    type="number"
                    min="1"
                    step="any"
                    value={packSize}
                    onChange={(e) => {
                      setPackSize(e.target.value);
                      if (priceError) setPriceError(null);
                    }}
                    placeholder="1000"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                  <p className="mt-1.5 text-[12px] text-[#526465]">
                    Mengikuti satuan barang: {selectedUomLabel}.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="harga-per-pak"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Harga per pak
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#526465]">
                      Rp
                    </span>
                    <Input
                      id="harga-per-pak"
                      type="number"
                      min="1"
                      value={pricePerPack}
                      onChange={(e) => {
                        setPricePerPack(e.target.value);
                        if (priceError) setPriceError(null);
                      }}
                      placeholder="18500"
                      className="h-10 rounded-lg border-[#DCE4E3] bg-white pl-9 text-[13px] tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="harga-min-order"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Minimal pesan (pak)
                  </label>
                  <Input
                    id="harga-min-order"
                    type="number"
                    min="1"
                    step="1"
                    value={minOrderPacks}
                    onChange={(e) => {
                      setMinOrderPacks(e.target.value);
                      if (priceError) setPriceError(null);
                    }}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                </div>

                {priceError && (
                  <p
                    role="alert"
                    className="text-[12px] font-medium text-[#A63817]"
                  >
                    {priceError}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPriceOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={ingredients.length === 0}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] disabled:opacity-50"
              >
                Simpan harga
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 08i Ubah pemasok Dialog */}
      <Dialog open={editSupOpen} onOpenChange={setEditSupOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleSaveSupplier} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                Ubah pemasok
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Perubahan berlaku untuk pesanan berikutnya.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="detail-sup-nama"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nama pemasok
                </label>
                <Input
                  id="detail-sup-nama"
                  value={supName}
                  onChange={(e) => {
                    setSupName(e.target.value);
                    if (supError) setSupError(null);
                  }}
                  placeholder="Pemasok B"
                  aria-invalid={supError === "Nama pemasok sudah dipakai"}
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px]"
                />
              </div>

              <div>
                <label
                  htmlFor="detail-sup-wa"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nomor WhatsApp
                </label>
                <Input
                  id="detail-sup-wa"
                  value={supWa}
                  onChange={(e) => setSupWa(e.target.value)}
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
                  htmlFor="detail-sup-ongkir"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Ongkos kirim
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#526465]">
                    Rp
                  </span>
                  <Input
                    id="detail-sup-ongkir"
                    type="number"
                    min="0"
                    value={supShipping}
                    onChange={(e) => setSupShipping(e.target.value)}
                    placeholder="15000"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white pl-9 text-[13px] tabular-nums"
                    required
                  />
                </div>
                <p className="mt-1.5 text-[12px] text-[#526465]">
                  Isi 0 kalau gratis.
                </p>
              </div>

              {supError && (
                <p
                  role="alert"
                  className="text-[12px] font-medium text-[#A63817]"
                >
                  {supError}
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditSupOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
              >
                Simpan perubahan
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
