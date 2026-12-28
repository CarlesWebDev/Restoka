"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import { toast } from "sonner";
import {
  useRestokaStore,
  formatNumber,
  getIngredientDaysLeft,
  getIngredientStatus,
  type DatasetPreset,
  type Ingredient,
} from "@/lib/mock-store";
import { Input } from "@/components/ui/input";
import { TablePageSkeleton } from "@/components/restoka/page-skeletons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatUnit(unit: string): string {
  const cleaned = unit.trim();
  if (cleaned.toLowerCase() === "pcs") return "buah";
  return cleaned;
}

function getBadgeMeta(ingredient: Ingredient): {
  label: string;
  tone: "critical" | "warning" | "safe" | "neutral";
} {
  const daysLeft = getIngredientDaysLeft(ingredient);
  if (daysLeft === null) {
    return { label: "Belum terjual", tone: "neutral" };
  }
  if (daysLeft <= Math.max(2, ingredient.leadTimeDays)) {
    return { label: "Kritis", tone: "critical" };
  }
  if (getIngredientStatus(ingredient) === "critical") {
    return { label: "Menipis", tone: "warning" };
  }
  return { label: "Aman", tone: "safe" };
}

function StokContent() {
  const searchParams = useSearchParams();
  const ingredients = useRestokaStore((s) => s.ingredients);
  const datasetPreset = useRestokaStore((s) => s.datasetPreset);
  const addIngredient = useRestokaStore((s) => s.addIngredient);
  const updateIngredient = useRestokaStore((s) => s.updateIngredient);
  const applyPreset = useRestokaStore((s) => s.applyPreset);

  const [presetBanner, setPresetBanner] = React.useState<string | null>(null);

  // Add modal state (06f) — auto-open if ?tambah=1
  const [addOpen, setAddOpen] = React.useState(
    () => searchParams.get("tambah") === "1"
  );
  const [addName, setAddName] = React.useState("");
  const [addUnit, setAddUnit] = React.useState("");
  const [addStock, setAddStock] = React.useState("");
  const [addLeadTime, setAddLeadTime] = React.useState("1");
  const [addShelfLife, setAddShelfLife] = React.useState("7");
  const [addNoShelfLife, setAddNoShelfLife] = React.useState(false);
  const [addSoldDirectly, setAddSoldDirectly] = React.useState(false);
  const [addError, setAddError] = React.useState<string | null>(null);

  // Edit modal state (06i)
  const [editingItem, setEditingItem] = React.useState<Ingredient | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editStock, setEditStock] = React.useState("");
  const [editLeadTime, setEditLeadTime] = React.useState("1");
  const [editShelfLife, setEditShelfLife] = React.useState("7");
  const [editNoShelfLife, setEditNoShelfLife] = React.useState(false);
  const [editSoldDirectly, setEditSoldDirectly] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  // Preset modal state (06j)
  const [presetOpen, setPresetOpen] = React.useState(false);
  const [isSwitchingPreset, setIsSwitchingPreset] = React.useState(false);
  const [selectedPreset, setSelectedPreset] = React.useState<
    Exclude<DatasetPreset, "empty">
  >(datasetPreset === "grocery" ? "grocery" : "cafe");
  const presetTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (presetTimerRef.current !== null) {
        window.clearTimeout(presetTimerRef.current);
      }
    };
  }, []);

  function resetAddForm() {
    setAddName("");
    setAddUnit("");
    setAddStock("");
    setAddLeadTime("1");
    setAddShelfLife("7");
    setAddNoShelfLife(false);
    setAddSoldDirectly(false);
    setAddError(null);
  }

  function openAddModal() {
    resetAddForm();
    setAddOpen(true);
  }

  function openEditModal(item: Ingredient) {
    setEditingItem(item);
    setEditName(item.name);
    setEditStock(String(item.currentStock));
    setEditLeadTime(String(item.leadTimeDays));
    const hasNoShelf = item.shelfLifeDays >= 365;
    setEditNoShelfLife(hasNoShelf);
    setEditShelfLife(hasNoShelf ? "" : String(item.shelfLifeDays));
    setEditSoldDirectly(Boolean(item.soldDirectly));
    setEditError(null);
  }

  function openPresetModal() {
    setSelectedPreset(datasetPreset === "grocery" ? "grocery" : "cafe");
    setPresetOpen(true);
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedName = addName.trim();
    if (!cleanedName) {
      setAddError("Nama barang wajib diisi.");
      return;
    }
    const isDuplicate = ingredients.some(
      (ing) => ing.name.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (isDuplicate) {
      setAddError("Nama barang sudah dipakai");
      return;
    }

    const cleanedUnit = addUnit.trim() || "buah";
    const stockNum = Number(addStock);
    const leadNum = Number(addLeadTime);
    const shelfNum = addNoShelfLife ? 365 : Number(addShelfLife);

    if (addStock.trim() === "" || Number.isNaN(stockNum) || stockNum < 0) {
      setAddError("Stok sekarang harus berupa angka 0 atau lebih.");
      return;
    }
    if (Number.isNaN(leadNum) || leadNum < 0) {
      setAddError("Lama pengiriman harus berupa angka 0 atau lebih.");
      return;
    }
    if (!addNoShelfLife && (Number.isNaN(shelfNum) || shelfNum < 1)) {
      setAddError("Masa simpan minimal 1 hari.");
      return;
    }

    addIngredient({
      name: cleanedName,
      unit: cleanedUnit,
      currentStock: stockNum,
      dailyUsage: 0,
      leadTimeDays: leadNum,
      shelfLifeDays: shelfNum,
      soldDirectly: addSoldDirectly,
    });

    setAddOpen(false);
    toast.success(`Barang "${cleanedName}" ditambahkan ke stok.`);
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;

    const cleanedName = editName.trim();
    if (!cleanedName) {
      setEditError("Nama barang wajib diisi.");
      return;
    }
    const isDuplicate = ingredients.some(
      (ing) =>
        ing.id !== editingItem.id &&
        ing.name.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (isDuplicate) {
      setEditError("Nama barang sudah dipakai");
      return;
    }

    const stockNum = Number(editStock);
    const leadNum = Number(editLeadTime);
    const shelfNum = editNoShelfLife ? 365 : Number(editShelfLife);

    if (Number.isNaN(stockNum) || stockNum < 0) {
      setEditError("Stok sekarang harus berupa angka 0 atau lebih.");
      return;
    }
    if (Number.isNaN(leadNum) || leadNum < 0) {
      setEditError("Lama pengiriman harus berupa angka 0 atau lebih.");
      return;
    }
    if (!editNoShelfLife && (Number.isNaN(shelfNum) || shelfNum < 1)) {
      setEditError("Masa simpan minimal 1 hari.");
      return;
    }

    updateIngredient(editingItem.id, {
      name: cleanedName,
      currentStock: stockNum,
      leadTimeDays: leadNum,
      shelfLifeDays: shelfNum,
      soldDirectly: editSoldDirectly,
    });

    setEditingItem(null);
    toast.success(`Perubahan pada "${cleanedName}" tersimpan.`);
  }

  function handleConfirmPreset() {
    const preset = selectedPreset;
    setPresetOpen(false);
    setIsSwitchingPreset(true);
    if (presetTimerRef.current !== null) {
      window.clearTimeout(presetTimerRef.current);
    }
    presetTimerRef.current = window.setTimeout(() => {
      applyPreset(preset);
      setPresetBanner(
        "Data contoh sudah terisi: barang, 3 pemasok, produk, dan 3 hari penjualan."
      );
      const label = preset === "cafe" ? "Kedai kopi" : "Toko kelontong";
      toast.success(`Data contoh ${label} berhasil diterapkan.`);
      setIsSwitchingPreset(false);
      presetTimerRef.current = null;
    }, 280);
  }

  if (isSwitchingPreset) {
    return <TablePageSkeleton />;
  }

  return (
    <div className="space-y-4">
      {/* 06c / 06k Preset confirmation banner ABOVE header card */}
      {presetBanner && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl bg-[#DCEAE8] px-4 py-3 text-[13px] font-medium text-[#0F6B6F]"
        >
          <span>✓ {presetBanner}</span>
        </div>
      )}

      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[20px] font-bold leading-tight text-[#102A2C]">
              Stok
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Sisa barang dan perkiraan kapan habis, dihitung dari penjualan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
            >
              Tambah barang
            </button>
            <Link
              href="/penjualan?catat=1"
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
            >
              Catat penjualan
            </Link>
            <Link
              href="/usulan?cek=1"
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Cek stok
            </Link>
          </div>
        </div>
      </section>

      {/* Main white rounded card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        {ingredients.length === 0 ? (
          /* 06b Empty state */
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Belum ada barang
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Tambahkan barang pertama Anda, atau isi data contoh untuk melihat cara kerja Restoka.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
              >
                Tambah barang
              </button>
              <button
                type="button"
                onClick={openPresetModal}
                className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
              >
                Isi data contoh
              </button>
            </div>
          </div>
        ) : (
          /* 06a Table */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DCE4E3] bg-white text-[12px] font-semibold text-[#526465]">
                  <th className="py-3 pr-4 text-left font-semibold">Barang</th>
                  <th className="px-4 py-3 text-left font-semibold">Sisa</th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Terpakai per hari
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Cukup untuk
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                  <th className="py-3 pl-4 text-right font-semibold">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4E3]">
                {ingredients.map((item) => {
                  const daysLeft = getIngredientDaysLeft(item);
                  const badge = getBadgeMeta(item);
                  const isLow =
                    badge.tone === "critical" || badge.tone === "warning";
                  const displayUnit = formatUnit(item.unit);
                  const progressPercent =
                    daysLeft === null
                      ? 0
                      : Math.min(
                          100,
                          Math.max(8, Math.round((daysLeft / 10) * 100))
                        );

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C]">
                        {item.name}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#102A2C] tabular-nums">
                        {formatNumber(item.currentStock)} {displayUnit}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] tabular-nums">
                        {daysLeft === null ? (
                          <span className="text-[#526465]">Belum ada</span>
                        ) : (
                          <span className="text-[#102A2C]">
                            {formatNumber(item.dailyUsage)} {displayUnit}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left">
                        {daysLeft === null ? (
                          <span className="text-[13px] text-[#526465]">
                            Belum bisa dihitung
                          </span>
                        ) : (
                          <div className="flex items-center gap-3 min-w-[140px]">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#DCE4E3]">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all",
                                  isLow ? "bg-[#D1522B]" : "bg-[#0F6B6F]"
                                )}
                                style={{ width: `${progressPercent}%` }}
                              />
                            </div>
                            <span
                              className={cn(
                                "shrink-0 text-[13px] tabular-nums",
                                isLow
                                  ? "font-semibold text-[#A63817]"
                                  : "font-medium text-[#102A2C]"
                              )}
                            >
                              {formatNumber(daysLeft)} hari
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold",
                            badge.tone === "safe" &&
                              "bg-[#DCEAE8] text-[#0F6B6F]",
                            (badge.tone === "critical" ||
                              badge.tone === "warning") &&
                              "bg-[#FDECE7] text-[#A63817]",
                            badge.tone === "neutral" &&
                              "bg-[#EEF2F2] text-[#526465]"
                          )}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3.5 pl-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-3.5 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#F5F7F7]"
                        >
                          Ubah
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

      {/* 06f / 06g / 06h Tambah barang Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-lg rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleAddSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                Tambah barang
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Barang yang stoknya ingin dipantau.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="add-barang-nama"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nama barang
                </label>
                <Input
                  id="add-barang-nama"
                  value={addName}
                  onChange={(e) => {
                    setAddName(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="Susu UHT"
                  aria-invalid={addError === "Nama barang sudah dipakai"}
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px]"
                  autoFocus
                />
                {addError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-[12px] font-medium text-[#A63817]"
                  >
                    {addError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="add-barang-satuan"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Satuan
                  </label>
                  <Input
                    id="add-barang-satuan"
                    value={addUnit}
                    onChange={(e) => setAddUnit(e.target.value)}
                    placeholder="ml"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px]"
                    required
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    ml, gram, atau buah
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="add-barang-stok"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Stok sekarang
                  </label>
                  <Input
                    id="add-barang-stok"
                    type="number"
                    min="0"
                    step="any"
                    value={addStock}
                    onChange={(e) => {
                      setAddStock(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder="24000"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Jumlah dalam satuan itu
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="add-barang-lead"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Lama pengiriman (hari)
                  </label>
                  <Input
                    id="add-barang-lead"
                    type="number"
                    min="0"
                    value={addLeadTime}
                    onChange={(e) => setAddLeadTime(e.target.value)}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Dari pesan sampai datang
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="add-barang-shelf"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Masa simpan (hari)
                  </label>
                  <Input
                    id="add-barang-shelf"
                    type="number"
                    min="1"
                    value={addNoShelfLife ? "" : addShelfLife}
                    onChange={(e) => setAddShelfLife(e.target.value)}
                    disabled={addNoShelfLife}
                    placeholder={addNoShelfLife ? "—" : "5"}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums disabled:bg-[#F5F7F7] disabled:text-[#526465]"
                    required={!addNoShelfLife}
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Sebelum basi atau rusak
                  </p>
                </div>
              </div>

              {/* 2 plain checkboxes on white (no gray box) */}
              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-[#102A2C]">
                  <input
                    type="checkbox"
                    checked={addNoShelfLife}
                    onChange={(e) => setAddNoShelfLife(e.target.checked)}
                    className="size-4 rounded border-[#DCE4E3] accent-[#0F6B6F]"
                  />
                  <span>Tidak punya masa simpan</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-[#102A2C]">
                  <input
                    type="checkbox"
                    checked={addSoldDirectly}
                    onChange={(e) => setAddSoldDirectly(e.target.checked)}
                    className="size-4 rounded border-[#DCE4E3] accent-[#0F6B6F]"
                  />
                  <span>Dijual langsung ke pelanggan</span>
                </label>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
              >
                Simpan barang
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 06i Ubah barang Dialog */}
      <Dialog
        open={editingItem !== null}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-lg rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                Ubah barang
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                Perubahan stok dicatat di Riwayat aktivitas.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="edit-barang-nama"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nama barang
                </label>
                <Input
                  id="edit-barang-nama"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (editError) setEditError(null);
                  }}
                  aria-invalid={editError === "Nama barang sudah dipakai"}
                  className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px]"
                />
                {editError && (
                  <p
                    role="alert"
                    className="mt-1.5 text-[12px] font-medium text-[#A63817]"
                  >
                    {editError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-barang-satuan"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Satuan
                  </label>
                  <Input
                    id="edit-barang-satuan"
                    value={editingItem ? formatUnit(editingItem.unit) : ""}
                    disabled
                    readOnly
                    className="h-10 rounded-lg border-[#DCE4E3] bg-[#EEF2F2] text-[13px] text-[#526465]"
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Satuan tidak bisa diubah.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="edit-barang-stok"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Stok sekarang
                  </label>
                  <Input
                    id="edit-barang-stok"
                    type="number"
                    min="0"
                    step="any"
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Hasil hitung fisik terakhir.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-barang-lead"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Lama pengiriman (hari)
                  </label>
                  <Input
                    id="edit-barang-lead"
                    type="number"
                    min="0"
                    value={editLeadTime}
                    onChange={(e) => setEditLeadTime(e.target.value)}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums"
                    required
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Dari pesan sampai datang
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="edit-barang-shelf"
                    className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                  >
                    Masa simpan (hari)
                  </label>
                  <Input
                    id="edit-barang-shelf"
                    type="number"
                    min="1"
                    value={editNoShelfLife ? "" : editShelfLife}
                    onChange={(e) => setEditShelfLife(e.target.value)}
                    disabled={editNoShelfLife}
                    placeholder={editNoShelfLife ? "—" : "5"}
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white text-[13px] tabular-nums disabled:bg-[#F5F7F7] disabled:text-[#526465]"
                    required={!editNoShelfLife}
                  />
                  <p className="mt-1 text-[11px] text-[#526465]">
                    Sebelum basi atau rusak
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-[#102A2C]">
                  <input
                    type="checkbox"
                    checked={editNoShelfLife}
                    onChange={(e) => setEditNoShelfLife(e.target.checked)}
                    className="size-4 rounded border-[#DCE4E3] accent-[#0F6B6F]"
                  />
                  <span>Tidak punya masa simpan</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-[13px] text-[#102A2C]">
                  <input
                    type="checkbox"
                    checked={editSoldDirectly}
                    onChange={(e) => setEditSoldDirectly(e.target.checked)}
                    className="size-4 rounded border-[#DCE4E3] accent-[#0F6B6F]"
                  />
                  <span>Dijual langsung ke pelanggan</span>
                </label>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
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

      {/* 06j Pilih data contoh Dialog */}
      <Dialog open={presetOpen} onOpenChange={setPresetOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <DialogHeader>
            <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
              Pilih data contoh
            </DialogTitle>
            <DialogDescription className="text-[13px] text-[#526465]">
              Pilih yang paling mirip dengan usaha Anda.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1" role="radiogroup" aria-label="Pilih data contoh">
            <button
              type="button"
              role="radio"
              aria-checked={selectedPreset === "cafe"}
              onClick={() => setSelectedPreset("cafe")}
              className={cn(
                "w-full rounded-xl bg-white p-4 text-left transition-colors",
                selectedPreset === "cafe"
                  ? "border-[1.5px] border-[#0F6B6F]"
                  : "border border-[#DCE4E3] hover:bg-[#F9FBFA]"
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border",
                      selectedPreset === "cafe"
                        ? "border-[#0F6B6F]"
                        : "border-[#B8C5C4]"
                    )}
                  >
                    {selectedPreset === "cafe" && (
                      <span className="size-2 rounded-full bg-[#0F6B6F]" />
                    )}
                  </span>
                  <span className="text-[14px] font-semibold text-[#102A2C]">
                    Kedai kopi
                  </span>
                </div>
                <span className="inline-flex items-center rounded-md bg-[#EEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#526465]">
                  Bahan
                </span>
              </div>
              <p className="mt-2 text-[15px] font-bold text-[#102A2C]">
                3 barang, 3 pemasok
              </p>
              <p className="mt-1 text-xs text-[#526465]">
                Bahan dipakai sesuai isi produknya. Ada pesanan susu ke Pemasok C.
              </p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedPreset === "grocery"}
              onClick={() => setSelectedPreset("grocery")}
              className={cn(
                "w-full rounded-xl bg-white p-4 text-left transition-colors",
                selectedPreset === "grocery"
                  ? "border-[1.5px] border-[#0F6B6F]"
                  : "border border-[#DCE4E3] hover:bg-[#F9FBFA]"
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border",
                      selectedPreset === "grocery"
                        ? "border-[#0F6B6F]"
                        : "border-[#B8C5C4]"
                    )}
                  >
                    {selectedPreset === "grocery" && (
                      <span className="size-2 rounded-full bg-[#0F6B6F]" />
                    )}
                  </span>
                  <span className="text-[14px] font-semibold text-[#102A2C]">
                    Toko kelontong
                  </span>
                </div>
                <span className="inline-flex items-center rounded-md bg-[#EEF2F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#526465]">
                  Eceran
                </span>
              </div>
              <p className="mt-2 text-[15px] font-bold text-[#102A2C]">
                4 barang, 3 pemasok
              </p>
              <p className="mt-1 text-xs text-[#526465]">
                Barang dijual langsung. Minyak goreng hampir habis.
              </p>
            </button>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setPresetOpen(false)}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#EEF2F2] px-5 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#DCE4E3]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmPreset}
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Isi data contoh
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function StokPage() {
  return (
    <Suspense fallback={<TablePageSkeleton />}>
      <StokContent />
    </Suspense>
  );
}
