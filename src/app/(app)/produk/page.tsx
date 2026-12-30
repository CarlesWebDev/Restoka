"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  api,
  ApiClientError,
  formatNumber,
  formatRupiah,
  notifyShellRefresh,
  type ApiIngredient,
  type ApiMenuItem,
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

interface DraftRecipeRow {
  key: string;
  ingredientId: string;
  quantity: string;
}

function makeRowKey() {
  return `row-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatUnit(unit: string): string {
  const cleaned = unit.trim();
  if (cleaned.toLowerCase() === "pcs") return "buah";
  return cleaned;
}

export default function ProdukPage() {
  const [menuItems, setMenuItems] = React.useState<ApiMenuItem[]>([]);
  const [ingredients, setIngredients] = React.useState<ApiIngredient[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const ingredientMap = React.useMemo(() => {
    const map = new Map<string, { name: string; unit: string }>();
    for (const ing of ingredients) {
      map.set(ing.id, { name: ing.name, unit: formatUnit(ing.uom) });
    }
    return map;
  }, [ingredients]);

  // Modal state (shared structure for 09c Tambah & 09e Ubah)
  const [modalMode, setModalMode] = React.useState<"add" | "edit" | null>(null);
  const [editingItem, setEditingItem] = React.useState<ApiMenuItem | null>(
    null
  );
  const [name, setName] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [recipeRows, setRecipeRows] = React.useState<DraftRecipeRow[]>([]);
  const [nameError, setNameError] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([api.getMenuItems(), api.getIngredients()])
      .then(([loadedMenu, loadedIngredients]) => {
        if (!cancelled) {
          setMenuItems(loadedMenu);
          setIngredients(loadedIngredients);
          setLoadError(null);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Gagal memuat daftar produk. Silakan coba lagi."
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
    setEditingItem(null);
    setName("");
    setPrice("");
    setNameError(null);
    setFormError(null);
    setRecipeRows(
      ingredients.length > 0
        ? [{ key: makeRowKey(), ingredientId: ingredients[0].id, quantity: "" }]
        : []
    );
  }

  function openEditModal(item: ApiMenuItem) {
    setModalMode("edit");
    setEditingItem(item);
    setName(item.name);
    setPrice(String(item.price));
    setNameError(null);
    setFormError(null);
    setRecipeRows(
      item.recipe.length > 0
        ? item.recipe.map((r) => ({
            key: makeRowKey(),
            ingredientId: r.ingredientId,
            quantity: String(r.qtyPerServing),
          }))
        : ingredients.length > 0
          ? [{ key: makeRowKey(), ingredientId: ingredients[0].id, quantity: "" }]
          : []
    );
  }

  function closeModal() {
    if (submitting) return;
    setModalMode(null);
    setEditingItem(null);
  }

  function addRecipeRow() {
    if (ingredients.length === 0) return;
    const usedIds = new Set(recipeRows.map((r) => r.ingredientId));
    const nextIngredient =
      ingredients.find((ing) => !usedIds.has(ing.id)) ?? ingredients[0];
    setRecipeRows((prev) => [
      ...prev,
      { key: makeRowKey(), ingredientId: nextIngredient.id, quantity: "" },
    ]);
  }

  function updateRecipeRow(
    key: string,
    patch: Partial<Pick<DraftRecipeRow, "ingredientId" | "quantity">>
  ) {
    setRecipeRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  function removeRecipeRow(key: string) {
    setRecipeRows((prev) => prev.filter((row) => row.key !== key));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const cleanedName = name.trim();
    if (!cleanedName) {
      setNameError("Nama produk wajib diisi.");
      return;
    }

    const priceNum = Number(price);
    if (price.trim() === "" || Number.isNaN(priceNum) || priceNum < 0) {
      setFormError("Harga jual harus berupa angka 0 atau lebih.");
      return;
    }

    const parsedRecipe: { ingredientId: string; qtyPerServing: number }[] = [];
    for (const row of recipeRows) {
      if (!row.ingredientId) continue;
      const qty = Number(row.quantity);
      if (Number.isNaN(qty) || qty <= 0) {
        setFormError("Jumlah takaran setiap bahan harus lebih dari 0.");
        return;
      }
      const existing = parsedRecipe.find(
        (r) => r.ingredientId === row.ingredientId
      );
      if (existing) {
        existing.qtyPerServing += qty;
      } else {
        parsedRecipe.push({
          ingredientId: row.ingredientId,
          qtyPerServing: qty,
        });
      }
    }

    setSubmitting(true);
    setNameError(null);
    setFormError(null);

    try {
      if (modalMode === "add") {
        await api.createMenuItem({
          name: cleanedName,
          price: Math.round(priceNum),
          recipe: parsedRecipe,
        });
        toast.success(`Produk "${cleanedName}" berhasil ditambahkan.`);
      } else if (modalMode === "edit" && editingItem) {
        await api.updateMenuItem(editingItem.id, {
          name: cleanedName,
          price: Math.round(priceNum),
          recipe: parsedRecipe,
        });
        toast.success(`Produk "${cleanedName}" berhasil diperbarui.`);
      }

      const [freshMenu, freshIngredients] = await Promise.all([
        api.getMenuItems(),
        api.getIngredients(),
      ]);
      setMenuItems(freshMenu);
      setIngredients(freshIngredients);
      notifyShellRefresh();
      setModalMode(null);
      setEditingItem(null);
    } catch (err: unknown) {
      if (
        err instanceof ApiClientError &&
        (err.status === 409 || err.code === "NAME_TAKEN")
      ) {
        setNameError("Nama produk sudah dipakai");
      } else {
        setFormError(
          err instanceof Error
            ? err.message
            : "Gagal menyimpan produk. Silakan coba lagi."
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
              Produk
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Yang Anda jual. Setiap penjualan mengurangi stok sesuai isi
              produknya.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-9 self-start items-center justify-center rounded-full bg-[#0F6B6F] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F] sm:self-auto"
          >
            Tambah produk
          </button>
        </div>
      </section>

      {/* Main content card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        {loadError ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Gagal memuat daftar produk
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
        ) : menuItems.length === 0 ? (
          /* 09b Empty state */
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <h2 className="text-[16px] font-bold text-[#102A2C]">
              Belum ada produk terdaftar
            </h2>
            <p className="mt-1 max-w-md text-[13px] text-[#526465]">
              Tambahkan produk yang Anda jual beserta isi bahannya agar setiap
              penjualan otomatis mengurangi stok.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0D5B5F]"
            >
              Tambah produk
            </button>
          </div>
        ) : (
          /* 09a Table */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#DCE4E3] bg-white text-[12px] font-semibold text-[#526465]">
                  <th className="py-3 pr-4 text-left font-semibold">Produk</th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Harga jual
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">
                    Isi per produk
                  </th>
                  <th className="py-3 pl-4 text-right font-semibold">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE4E3]">
                {menuItems.map((item) => {
                  const recipeSummary =
                    item.recipe.length === 0
                      ? "Belum ada bahan"
                      : item.recipe
                          .map((r) => {
                            const meta = ingredientMap.get(r.ingredientId);
                            const unitLabel = r.uom
                              ? formatUnit(r.uom)
                              : (meta?.unit ?? "");
                            const itemName = r.name || meta?.name || "Bahan";
                            const qtyPart = [
                              formatNumber(r.qtyPerServing),
                              unitLabel,
                            ]
                              .filter(Boolean)
                              .join(" ");
                            return `${qtyPart} ${itemName}`.trim();
                          })
                          .join(", ");

                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#F9FBFA]"
                    >
                      <td className="py-3.5 pr-4 align-middle text-[13px] font-semibold text-[#102A2C]">
                        {item.name}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#102A2C] tabular-nums">
                        {formatRupiah(item.price)}
                      </td>

                      <td className="px-4 py-3.5 align-middle text-left text-[13px] text-[#526465]">
                        {recipeSummary}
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

      {/* 09c / 09d / 09e Tambah & Ubah produk Dialog */}
      <Dialog
        open={modalMode !== null}
        onOpenChange={(open) => {
          if (!open) closeModal();
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-lg rounded-2xl border border-[#DCE4E3] bg-white p-6"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-[18px] font-bold text-[#102A2C]">
                {modalMode === "edit" ? "Ubah produk" : "Tambah produk"}
              </DialogTitle>
              <DialogDescription className="text-[13px] text-[#526465]">
                {modalMode === "edit"
                  ? "Penjualan yang sudah tercatat ikut memakai isi yang baru."
                  : "Isi barang yang terpakai setiap satu produk terjual."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="produk-nama"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Nama produk
                </label>
                <Input
                  id="produk-nama"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Kopi Susu"
                  aria-invalid={nameError === "Nama produk sudah dipakai"}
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
                  htmlFor="produk-harga"
                  className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                >
                  Harga jual
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#526465]">
                    Rp
                  </span>
                  <Input
                    id="produk-harga"
                    type="number"
                    min="0"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="22000"
                    className="h-10 rounded-lg border-[#DCE4E3] bg-white pl-9 text-[13px] tabular-nums"
                    required
                  />
                </div>
              </div>

              {/* Dynamic recipe rows */}
              <div className="space-y-3">
                {ingredients.length === 0 ? (
                  <div className="rounded-xl border border-[#DCE4E3] bg-[#F9FBFA] p-3.5 text-[12px] text-[#526465]">
                    Belum ada barang di stok.{" "}
                    <Link
                      href="/stok?tambah=1"
                      className="font-semibold text-[#0F6B6F] underline underline-offset-2"
                    >
                      Tambah barang dulu
                    </Link>{" "}
                    agar bisa dimasukkan ke isi produk.
                  </div>
                ) : (
                  <>
                    <div className="max-h-60 space-y-3 overflow-y-auto pr-0.5">
                      {recipeRows.map((row, idx) => {
                        const selectedMeta = ingredientMap.get(
                          row.ingredientId
                        );
                        return (
                          <div
                            key={row.key}
                            className="grid grid-cols-2 gap-3"
                          >
                            <div>
                              <label
                                htmlFor={`produk-barang-${row.key}`}
                                className="mb-1.5 block text-[13px] font-medium text-[#102A2C]"
                              >
                                Barang {idx + 1}
                              </label>
                              <select
                                id={`produk-barang-${row.key}`}
                                value={row.ingredientId}
                                onChange={(e) =>
                                  updateRecipeRow(row.key, {
                                    ingredientId: e.target.value,
                                  })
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
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`produk-qty-${row.key}`}
                                  className="block text-[13px] font-medium text-[#102A2C]"
                                >
                                  Dipakai per produk
                                </label>
                                {recipeRows.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeRecipeRow(row.key)}
                                    className="text-[11px] font-medium text-[#526465] transition-colors hover:text-[#A63817]"
                                  >
                                    Hapus
                                  </button>
                                )}
                              </div>
                              <div className="relative">
                                <Input
                                  id={`produk-qty-${row.key}`}
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={row.quantity}
                                  onChange={(e) => {
                                    updateRecipeRow(row.key, {
                                      quantity: e.target.value,
                                    });
                                    if (formError) setFormError(null);
                                  }}
                                  placeholder="200"
                                  className="h-10 rounded-lg border-[#DCE4E3] bg-white pr-12 text-[13px] tabular-nums"
                                  required
                                />
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-[#526465]">
                                  {selectedMeta?.unit ?? ""}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={addRecipeRow}
                      className="w-full rounded-full border border-[#DCE4E3] bg-white py-2 text-sm font-semibold text-[#102A2C] transition-colors hover:bg-[#F7FAFA]"
                    >
                      Tambah barang lain
                    </button>
                  </>
                )}

                {formError && (
                  <p
                    role="alert"
                    className="text-[12px] font-medium text-[#A63817]"
                  >
                    {formError}
                  </p>
                )}
              </div>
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
                    : "Simpan produk"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
