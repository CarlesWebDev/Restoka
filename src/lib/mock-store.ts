"use client";

import { create } from "zustand";
import {
  createCafePreset,
  createEmptyPreset,
  createGroceryPreset,
  createInitialGoogleState,
} from "@/data";

export type DatasetPreset = "cafe" | "grocery" | "empty";
export type StockStatus = "critical" | "safe";
export type ProposalTrigger = "out_of_stock" | "low_stock" | "price_increase";
export type ProposalStatus = "active" | "resolved" | "dismissed";
export type PurchaseOrderStatus =
  | "draft"
  | "approved"
  | "sent"
  | "out_of_stock"
  | "replaced"
  | "rejected";
export type AgentLogActor = "Restoka" | "Anda";
export type GoogleIntegrationStatus = "disconnected" | "denied" | "connected";

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  currentStock: number;
  dailyUsage: number;
  leadTimeDays: number;
  shelfLifeDays: number;
  soldDirectly?: boolean;
  unitPrice?: number;
}

export interface RecipeItem {
  ingredientId: string;
  quantity: number;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  recipes: RecipeItem[];
}

export interface DailySaleEntry {
  menuItemId: string;
  quantity: number;
}

export interface DailySaleRecord {
  date: string;
  entries: DailySaleEntry[];
}

export interface SupplierPrice {
  ingredientId: string;
  packSize: number;
  packUnit: string;
  pricePerPack: number;
  minOrderPacks: number;
  previousPricePerPack?: number;
  effectiveAt?: string;
}

export interface Supplier {
  id: string;
  name: string;
  whatsapp: string;
  shippingCost: number;
  prices: SupplierPrice[];
}

export interface ProposalOption {
  id: string;
  supplierId: string;
  supplierName: string;
  packs: number;
  packSize: number;
  packUnit: string;
  unitPrice: number;
  shippingCost: number;
  totalCost: number;
  wasteAmount: number;
  wasteUnit: string;
  recommended: boolean;
  reason: string;
}

export interface ProposalSubstitute {
  ingredientId: string;
  ingredientName: string;
  note: string;
}

export interface Proposal {
  id: string;
  trigger: ProposalTrigger;
  status: ProposalStatus;
  ingredientId: string;
  ingredientName: string;
  title: string;
  summary: string;
  needDays: number;
  createdAt: string;
  replacesOrderId?: string;
  sourceSupplierName?: string;
  supplierMessage?: string;
  options: ProposalOption[];
  substitute?: ProposalSubstitute;
}

export interface PurchaseOrder {
  id: string;
  code: string;
  proposalId?: string;
  ingredientId: string;
  ingredientName: string;
  supplierId: string;
  supplierName: string;
  supplierWhatsapp: string;
  packs: number;
  packSize: number;
  packUnit: string;
  unitPrice: number;
  shippingCost: number;
  totalCost: number;
  status: PurchaseOrderStatus;
  replacesOrderId?: string;
  note?: string;
  outOfStockNote?: string;
  approvedAt?: string;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentLog {
  id: string;
  actor: AgentLogActor;
  action: string;
  detail: string;
  timestamp: string;
}

export interface SheetImportRow {
  rowNumber: number;
  date: string;
  itemName: string;
  quantity: number | string;
  status: "valid" | "error";
  errorMessage?: string;
}

export interface GmailAlert {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  supplierName: string;
  dismissed: boolean;
}

export interface GoogleIntegrationState {
  status: GoogleIntegrationStatus;
  accountEmail?: string;
  spreadsheetName: string;
  availableSpreadsheets: string[];
  lastSyncedAt?: string;
  sheetRows: SheetImportRow[];
  gmailAlert: GmailAlert | null;
}

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  const formatted = Math.abs(rounded).toLocaleString("id-ID");
  return `${sign}Rp${formatted}`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("id-ID");
}

export function getIngredientDaysLeft(ingredient: Ingredient): number | null {
  if (ingredient.dailyUsage <= 0) return null;
  return Math.max(0, Math.round((ingredient.currentStock / ingredient.dailyUsage) * 10) / 10);
}

export function getIngredientStatus(ingredient: Ingredient): StockStatus {
  const daysLeft = getIngredientDaysLeft(ingredient);
  if (daysLeft === null) return "safe";
  return daysLeft <= Math.max(2, ingredient.leadTimeDays + 1) ? "critical" : "safe";
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatTimeNow(): string {
  const d = new Date();
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export interface RestokaStoreState {
  businessName: string;
  datasetPreset: DatasetPreset;
  ingredients: Ingredient[];
  menuItems: MenuItem[];
  dailySales: DailySaleRecord[];
  suppliers: Supplier[];
  proposals: Proposal[];
  purchaseOrders: PurchaseOrder[];
  agentLogs: AgentLog[];
  googleIntegration: GoogleIntegrationState;

  setBusinessName: (name: string) => void;
  applyPreset: (preset: DatasetPreset) => void;

  addIngredient: (input: Omit<Ingredient, "id">) => Ingredient;
  updateIngredient: (id: string, patch: Partial<Omit<Ingredient, "id">>) => void;

  addMenuItem: (input: Omit<MenuItem, "id">) => MenuItem;
  updateMenuItem: (id: string, patch: Partial<Omit<MenuItem, "id">>) => void;

  saveDailySales: (date: string, entries: DailySaleEntry[]) => void;

  addSupplier: (
    input: Omit<Supplier, "id" | "prices"> & { prices?: SupplierPrice[] }
  ) => Supplier;
  updateSupplier: (id: string, patch: Partial<Omit<Supplier, "id">>) => void;
  setSupplierPrice: (
    supplierId: string,
    price: Omit<SupplierPrice, "previousPricePerPack">
  ) => { priceIncreased: boolean };

  runAgentCheck: () => Proposal | null;
  createReplacementProposal: (
    orderId: string,
    supplierMessage?: string
  ) => Proposal | null;
  createDraftFromOption: (
    proposalId: string,
    optionId: string
  ) => PurchaseOrder | null;

  updateOrder: (
    orderId: string,
    patch: Partial<
      Pick<
        PurchaseOrder,
        "packs" | "shippingCost" | "unitPrice" | "outOfStockNote" | "note"
      >
    >
  ) => void;
  approveOrder: (orderId: string) => void;
  rejectOrder: (orderId: string) => void;
  sendOrder: (orderId: string) => string;
  markOrderOutOfStock: (
    orderId: string,
    supplierMessage?: string
  ) => Proposal | null;

  addLog: (actor: AgentLogActor, action: string, detail: string) => void;

  connectGoogle: (email?: string) => void;
  denyGoogle: () => void;
  selectSpreadsheet: (name: string) => void;
  disconnectGoogle: () => void;
  importSalesFromSheet: () => { importedCount: number; skippedCount: number };
  dismissGmailAlert: () => void;
}

const initialCafe = createCafePreset();

export const useRestokaStore = create<RestokaStoreState>((set, get) => ({
  businessName: "Usaha Saya",
  datasetPreset: "cafe",
  ...initialCafe,
  googleIntegration: createInitialGoogleState(),

  setBusinessName: (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set({ businessName: trimmed });
    get().addLog("Anda", "Mengubah nama usaha", `Nama usaha diperbarui menjadi "${trimmed}".`);
  },

  applyPreset: (preset) => {
    const data =
      preset === "cafe"
        ? createCafePreset()
        : preset === "grocery"
          ? createGroceryPreset()
          : createEmptyPreset();
    set({
      datasetPreset: preset,
      ...data,
    });
  },

  addIngredient: (input) => {
    const item: Ingredient = {
      ...input,
      id: makeId("ing"),
    };
    set((state) => ({
      ingredients: [item, ...state.ingredients],
    }));
    get().addLog(
      "Anda",
      "Menambah barang",
      `${item.name} (${formatNumber(item.currentStock)} ${item.unit}).`
    );
    return item;
  },

  updateIngredient: (id, patch) => {
    set((state) => ({
      ingredients: state.ingredients.map((ing) =>
        ing.id === id ? { ...ing, ...patch } : ing
      ),
    }));
    const updated = get().ingredients.find((ing) => ing.id === id);
    if (updated) {
      get().addLog(
        "Anda",
        "Memperbarui stok barang",
        `${updated.name}: stok ${formatNumber(updated.currentStock)} ${updated.unit}.`
      );
    }
  },

  addMenuItem: (input) => {
    const item: MenuItem = {
      ...input,
      id: makeId("menu"),
    };
    set((state) => ({
      menuItems: [item, ...state.menuItems],
    }));
    get().addLog(
      "Anda",
      "Menambah produk",
      `${item.name} (${formatRupiah(item.price)}).`
    );
    return item;
  },

  updateMenuItem: (id, patch) => {
    set((state) => ({
      menuItems: state.menuItems.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    }));
    const updated = get().menuItems.find((m) => m.id === id);
    if (updated) {
      get().addLog(
        "Anda",
        "Memperbarui produk",
        `${updated.name} (${formatRupiah(updated.price)}).`
      );
    }
  },

  saveDailySales: (date, entries) => {
    set((state) => {
      const filtered = state.dailySales.filter((rec) => rec.date !== date);
      const nextSales = [{ date, entries }, ...filtered].sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      // Recalculate dailyUsage for ingredients referenced in recipes
      const totalByIngredient = new Map<string, number>();
      const referencedIngredients = new Set<string>();

      for (const menu of state.menuItems) {
        for (const r of menu.recipes) {
          referencedIngredients.add(r.ingredientId);
        }
      }

      for (const rec of nextSales) {
        for (const entry of rec.entries) {
          const menu = state.menuItems.find((m) => m.id === entry.menuItemId);
          if (!menu) continue;
          for (const r of menu.recipes) {
            const prev = totalByIngredient.get(r.ingredientId) ?? 0;
            totalByIngredient.set(r.ingredientId, prev + entry.quantity * r.quantity);
          }
        }
      }

      const dayCount = Math.max(1, nextSales.length);
      const nextIngredients = state.ingredients.map((ing) => {
        if (!referencedIngredients.has(ing.id)) return ing;
        const total = totalByIngredient.get(ing.id) ?? 0;
        return {
          ...ing,
          dailyUsage: Math.round(total / dayCount),
        };
      });

      return {
        dailySales: nextSales,
        ingredients: nextIngredients,
      };
    });

    const totalQty = entries.reduce((sum, e) => sum + e.quantity, 0);
    get().addLog(
      "Anda",
      "Mencatat penjualan harian",
      `Tanggal ${date}: total ${formatNumber(totalQty)} item terjual.`
    );
  },

  addSupplier: (input) => {
    const supplier: Supplier = {
      id: makeId("sup"),
      name: input.name,
      whatsapp: input.whatsapp,
      shippingCost: input.shippingCost,
      prices: input.prices ?? [],
    };
    set((state) => ({
      suppliers: [supplier, ...state.suppliers],
    }));
    get().addLog(
      "Anda",
      "Menambah pemasok",
      `${supplier.name} (ongkir ${formatRupiah(supplier.shippingCost)}).`
    );
    return supplier;
  },

  updateSupplier: (id, patch) => {
    set((state) => ({
      suppliers: state.suppliers.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  },

  setSupplierPrice: (supplierId, price) => {
    const state = get();
    const supplier = state.suppliers.find((s) => s.id === supplierId);
    const ingredient = state.ingredients.find((i) => i.id === price.ingredientId);
    if (!supplier) return { priceIncreased: false };

    const existing = supplier.prices.find(
      (p) => p.ingredientId === price.ingredientId
    );
    const priceIncreased =
      existing !== undefined && price.pricePerPack > existing.pricePerPack;

    const nextPrice: SupplierPrice = {
      ...price,
      previousPricePerPack: priceIncreased
        ? existing.pricePerPack
        : existing?.previousPricePerPack,
    };

    set((s) => ({
      suppliers: s.suppliers.map((sup) => {
        if (sup.id !== supplierId) return sup;
        const others = sup.prices.filter(
          (p) => p.ingredientId !== price.ingredientId
        );
        return { ...sup, prices: [...others, nextPrice] };
      }),
    }));

    if (priceIncreased && existing && ingredient) {
      const diffPct = Math.round(
        ((price.pricePerPack - existing.pricePerPack) / existing.pricePerPack) *
          1000
      ) / 10;
      const newProposal: Proposal = {
        id: makeId("prop"),
        trigger: "price_increase",
        status: "active",
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        title: `Harga ${ingredient.name} naik ${diffPct}% di ${supplier.name}`,
        summary: `Harga berubah dari ${formatRupiah(existing.pricePerPack)} menjadi ${formatRupiah(price.pricePerPack)} per ${price.packUnit}.`,
        needDays: 4,
        createdAt: `Hari ini, ${formatTimeNow()}`,
        options: [
          {
            id: makeId("opt"),
            supplierId: supplier.id,
            supplierName: supplier.name,
            packs: Math.max(price.minOrderPacks, 1),
            packSize: price.packSize,
            packUnit: price.packUnit,
            unitPrice: price.pricePerPack,
            shippingCost: supplier.shippingCost,
            totalCost:
              Math.max(price.minOrderPacks, 1) * price.pricePerPack +
              supplier.shippingCost,
            wasteAmount: 0,
            wasteUnit: ingredient.unit,
            recommended: true,
            reason: "Harga terbaru tercatat dari pemasok ini.",
          },
        ],
      };

      set((s) => ({
        proposals: [newProposal, ...s.proposals],
      }));

      get().addLog(
        "Restoka",
        "Mendeteksi kenaikan harga pemasok",
        `${ingredient.name} di ${supplier.name} naik dari ${formatRupiah(existing.pricePerPack)} ke ${formatRupiah(price.pricePerPack)}/${price.packUnit}.`
      );
    } else if (ingredient) {
      get().addLog(
        "Anda",
        "Mengatur harga pemasok",
        `${ingredient.name} di ${supplier.name}: ${formatRupiah(price.pricePerPack)}/${price.packUnit} (min ${price.minOrderPacks} ${price.packUnit}).`
      );
    }

    return { priceIncreased };
  },

  runAgentCheck: () => {
    const state = get();
    const critical =
      state.ingredients.find((ing) => getIngredientStatus(ing) === "critical") ??
      state.ingredients[0];

    if (!critical) {
      get().addLog(
        "Restoka",
        "Pemeriksaan stok selesai",
        "Belum ada barang yang terdaftar untuk diperiksa."
      );
      return null;
    }

    const needDays = 4;
    const neededAmount = Math.max(
      critical.dailyUsage * (needDays - 1),
      critical.dailyUsage > 0 ? critical.dailyUsage * 3 : 1
    );
    const maxUsableBeforeSpoil =
      critical.dailyUsage > 0
        ? critical.dailyUsage * Math.max(1, critical.shelfLifeDays - 1)
        : Number.MAX_SAFE_INTEGER;

    const matchingSuppliers = state.suppliers
      .map((sup) => {
        const price = sup.prices.find((p) => p.ingredientId === critical.id);
        if (!price) return null;
        const packsForNeed = Math.ceil(neededAmount / Math.max(1, price.packSize));
        const packs = Math.max(price.minOrderPacks, packsForNeed);
        const totalUnits = packs * price.packSize;
        const wasteAmount = Math.max(0, totalUnits - maxUsableBeforeSpoil);
        const totalCost = packs * price.pricePerPack + sup.shippingCost;
        return {
          supplier: sup,
          price,
          packs,
          wasteAmount,
          totalCost,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.totalCost - b.totalCost);

    const options: ProposalOption[] = matchingSuppliers.map((item, idx) => ({
      id: makeId("opt"),
      supplierId: item.supplier.id,
      supplierName: item.supplier.name,
      packs: item.packs,
      packSize: item.price.packSize,
      packUnit: item.price.packUnit,
      unitPrice: item.price.pricePerPack,
      shippingCost: item.supplier.shippingCost,
      totalCost: item.totalCost,
      wasteAmount: item.wasteAmount,
      wasteUnit: critical.unit,
      recommended: idx === 0,
      reason:
        item.wasteAmount > 0
          ? `Minimal pesan ${item.price.minOrderPacks} ${item.price.packUnit} membuat ${formatNumber(item.wasteAmount)} ${critical.unit} berisiko terbuang sebelum terpakai.`
          : `Total biaya ${formatRupiah(item.totalCost)} tanpa sisa terbuang untuk kebutuhan ${needDays} hari.`,
    }));

    const daysLeft = getIngredientDaysLeft(critical);
    const proposal: Proposal = {
      id: makeId("prop"),
      trigger: "low_stock",
      status: "active",
      ingredientId: critical.id,
      ingredientName: critical.name,
      title: `Usulan pengadaan ${critical.name}`,
      summary:
        daysLeft !== null
          ? `Stok ${critical.name} tersisa ${formatNumber(critical.currentStock)} ${critical.unit} (cukup ${daysLeft} hari). Restoka menyiapkan ${options.length} pilihan pemasok.`
          : `Restoka memeriksa stok ${critical.name} dan menemukan ${options.length} pilihan pemasok.`,
      needDays,
      createdAt: `Hari ini, ${formatTimeNow()}`,
      options,
    };

    set((s) => ({
      proposals: [proposal, ...s.proposals],
    }));

    get().addLog(
      "Restoka",
      "Memeriksa stok & membuat usulan",
      `Usulan pengadaan ${critical.name} dibuat dengan ${options.length} pilihan pemasok.`
    );

    return proposal;
  },

  createReplacementProposal: (orderId, supplierMessage) => {
    const state = get();
    const order = state.purchaseOrders.find((po) => po.id === orderId);
    if (!order) return null;

    const ingredient = state.ingredients.find((i) => i.id === order.ingredientId);
    const oatSubstitute = state.ingredients.find(
      (i) => i.id !== order.ingredientId && i.name.toLowerCase().includes("oat")
    );

    const otherSuppliers = state.suppliers
      .filter((s) => s.id !== order.supplierId)
      .map((sup) => {
        const price = sup.prices.find((p) => p.ingredientId === order.ingredientId);
        if (!price) return null;
        const packs = Math.max(price.minOrderPacks, order.packs);
        const totalUnits = packs * price.packSize;
        const usableCap =
          ingredient && ingredient.dailyUsage > 0
            ? ingredient.dailyUsage * Math.max(1, ingredient.shelfLifeDays - 1)
            : totalUnits;
        const wasteAmount = Math.max(0, totalUnits - usableCap);
        const totalCost = packs * price.pricePerPack + sup.shippingCost;
        return {
          supplier: sup,
          price,
          packs,
          wasteAmount,
          totalCost,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.totalCost - b.totalCost);

    const options: ProposalOption[] = otherSuppliers.map((item, idx) => ({
      id: makeId("opt"),
      supplierId: item.supplier.id,
      supplierName: item.supplier.name,
      packs: item.packs,
      packSize: item.price.packSize,
      packUnit: item.price.packUnit,
      unitPrice: item.price.pricePerPack,
      shippingCost: item.supplier.shippingCost,
      totalCost: item.totalCost,
      wasteAmount: item.wasteAmount,
      wasteUnit: ingredient?.unit ?? "ml",
      recommended: idx === 0,
      reason:
        item.wasteAmount > 0
          ? `Minimal pesan ${item.price.minOrderPacks} ${item.price.packUnit} membuat ${formatNumber(item.wasteAmount)} ${ingredient?.unit ?? "ml"} berisiko basi sebelum terpakai.`
          : `Minimal pesan ${item.price.minOrderPacks} ${item.price.packUnit}. Total ${formatRupiah(item.totalCost)} tanpa sisa terbuang.`,
    }));

    const proposal: Proposal = {
      id: makeId("prop"),
      trigger: "out_of_stock",
      status: "active",
      ingredientId: order.ingredientId,
      ingredientName: order.ingredientName,
      title: `Pengganti ${order.supplierName} untuk ${order.ingredientName}`,
      summary: `${order.supplierName} kehabisan stok. Restoka membandingkan ${options.length} pemasok pengganti untuk kebutuhan 4 hari.`,
      needDays: 4,
      createdAt: `Hari ini, ${formatTimeNow()}`,
      replacesOrderId: order.id,
      sourceSupplierName: order.supplierName,
      supplierMessage,
      options,
      substitute: oatSubstitute
        ? {
            ingredientId: oatSubstitute.id,
            ingredientName: oatSubstitute.name,
            note: `Stok ${oatSubstitute.name} masih ${formatNumber(oatSubstitute.currentStock)} ${oatSubstitute.unit} dan bisa digunakan sementara.`,
          }
        : undefined,
    };

    set((s) => ({
      proposals: [proposal, ...s.proposals],
    }));

    get().addLog(
      "Restoka",
      "Menyiapkan usulan pemasok pengganti",
      `Menemukan ${options.length} opsi pengganti ${order.supplierName} untuk ${order.ingredientName}.`
    );

    return proposal;
  },

  createDraftFromOption: (proposalId, optionId) => {
    const state = get();
    const proposal = state.proposals.find((p) => p.id === proposalId);
    if (!proposal) return null;
    const option = proposal.options.find((o) => o.id === optionId);
    if (!option) return null;
    const supplier = state.suppliers.find((s) => s.id === option.supplierId);

    const nextNumber = state.purchaseOrders.length + 1;
    const code = `PO-${String(nextNumber).padStart(3, "0")}`;
    const nowLabel = `Hari ini, ${formatTimeNow()}`;

    const order: PurchaseOrder = {
      id: makeId("po"),
      code,
      proposalId: proposal.id,
      ingredientId: proposal.ingredientId,
      ingredientName: proposal.ingredientName,
      supplierId: option.supplierId,
      supplierName: option.supplierName,
      supplierWhatsapp: supplier?.whatsapp ?? "6200000000000",
      packs: option.packs,
      packSize: option.packSize,
      packUnit: option.packUnit,
      unitPrice: option.unitPrice,
      shippingCost: option.shippingCost,
      totalCost: option.totalCost,
      status: "draft",
      replacesOrderId: proposal.replacesOrderId,
      note: "Kirim sebelum jam 9 pagi",
      createdAt: nowLabel,
      updatedAt: nowLabel,
    };

    set((s) => ({
      purchaseOrders: [order, ...s.purchaseOrders],
      proposals: s.proposals.map((p) =>
        p.id === proposalId ? { ...p, status: "resolved" } : p
      ),
    }));

    get().addLog(
      "Anda",
      `Membuat draf pesanan ${code}`,
      `${option.packs} ${option.packUnit} ${proposal.ingredientName} ke ${option.supplierName} (${formatRupiah(option.totalCost)}).`
    );

    return order;
  },

  updateOrder: (orderId, patch) => {
    set((state) => ({
      purchaseOrders: state.purchaseOrders.map((po) => {
        if (po.id !== orderId) return po;
        const packs = patch.packs ?? po.packs;
        const unitPrice = patch.unitPrice ?? po.unitPrice;
        const shippingCost = patch.shippingCost ?? po.shippingCost;
        return {
          ...po,
          ...patch,
          status: po.status === "approved" ? "draft" : po.status,
          totalCost: packs * unitPrice + shippingCost,
          updatedAt: `Hari ini, ${formatTimeNow()}`,
        };
      }),
    }));
  },

  approveOrder: (orderId) => {
    const order = get().purchaseOrders.find((po) => po.id === orderId);
    if (!order) return;
    const nowLabel = `Hari ini, ${formatTimeNow()}`;
    set((state) => ({
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === orderId
          ? {
              ...po,
              status: "approved",
              approvedAt: nowLabel,
              updatedAt: nowLabel,
            }
          : po
      ),
    }));
    get().addLog(
      "Anda",
      `Menyetujui pesanan ${order.code}`,
      `${order.packs} ${order.packUnit} ${order.ingredientName} ke ${order.supplierName} (${formatRupiah(order.totalCost)}).`
    );
  },

  rejectOrder: (orderId) => {
    const order = get().purchaseOrders.find((po) => po.id === orderId);
    if (!order) return;
    set((state) => ({
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === orderId
          ? { ...po, status: "rejected", updatedAt: `Hari ini, ${formatTimeNow()}` }
          : po
      ),
    }));
    get().addLog(
      "Anda",
      `Menolak pesanan ${order.code}`,
      `${order.ingredientName} ke ${order.supplierName} dibatalkan.`
    );
  },

  sendOrder: (orderId) => {
    const state = get();
    const order = state.purchaseOrders.find((po) => po.id === orderId);
    if (!order) return "";

    const nowLabel = `Hari ini, ${formatTimeNow()}`;
    set((s) => ({
      purchaseOrders: s.purchaseOrders.map((po) => {
        if (po.id === orderId) {
          return { ...po, status: "sent", sentAt: nowLabel, updatedAt: nowLabel };
        }
        if (order.replacesOrderId && po.id === order.replacesOrderId) {
          return {
            ...po,
            status: "replaced",
            updatedAt: nowLabel,
          };
        }
        return po;
      }),
    }));

    get().addLog(
      "Anda",
      `Mengirim pesanan ${order.code} via WhatsApp`,
      `${order.packs} ${order.packUnit} ${order.ingredientName} ke ${order.supplierName} (${formatRupiah(order.totalCost)}).`
    );

    if (order.replacesOrderId) {
      const oldOrder = state.purchaseOrders.find(
        (po) => po.id === order.replacesOrderId
      );
      if (oldOrder) {
        get().addLog(
          "Restoka",
          `Menandai ${oldOrder.code} diganti`,
          `Pesanan ke ${oldOrder.supplierName} digantikan oleh ${order.code} ke ${order.supplierName}.`
        );
      }
    }

    const message = [
      `Halo ${order.supplierName}, kami dari ${state.businessName}.`,
      `Mohon proses pesanan ${order.code}:`,
      `- ${order.ingredientName}: ${order.packs} ${order.packUnit} (${formatRupiah(order.unitPrice)}/${order.packUnit})`,
      `- Ongkir: ${formatRupiah(order.shippingCost)}`,
      `- Estimasi total: ${formatRupiah(order.totalCost)}`,
      "Terima kasih.",
    ].join("\n");

    const phone = order.supplierWhatsapp.replace(/\D/g, "");
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  },

  markOrderOutOfStock: (orderId, supplierMessage) => {
    const order = get().purchaseOrders.find((po) => po.id === orderId);
    if (!order) return null;

    const note =
      supplierMessage?.trim() ||
      "Pemasok mengabarkan stok sedang kosong.";

    set((state) => ({
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === orderId
          ? {
              ...po,
              status: "out_of_stock",
              outOfStockNote: note,
              updatedAt: `Hari ini, ${formatTimeNow()}`,
            }
          : po
      ),
    }));

    get().addLog(
      "Anda",
      `Menandai ${order.code} stok habis`,
      `${order.supplierName}: "${note}"`
    );

    return get().createReplacementProposal(orderId, note);
  },

  addLog: (actor, action, detail) => {
    const entry: AgentLog = {
      id: makeId("log"),
      actor,
      action,
      detail,
      timestamp: `Hari ini, ${formatTimeNow()}`,
    };
    set((state) => ({
      agentLogs: [entry, ...state.agentLogs],
    }));
  },

  connectGoogle: (email = "pemilik@usaha.id") => {
    set((state) => ({
      googleIntegration: {
        ...state.googleIntegration,
        status: "connected",
        accountEmail: email,
        lastSyncedAt: `Hari ini, ${formatTimeNow()}`,
      },
    }));
    get().addLog(
      "Anda",
      "Menghubungkan akun Google",
      `Google Sheets & Gmail terhubung dengan ${email}.`
    );
  },

  denyGoogle: () => {
    set((state) => ({
      googleIntegration: {
        ...state.googleIntegration,
        status: "denied",
      },
    }));
  },

  selectSpreadsheet: (name) => {
    set((state) => ({
      googleIntegration: {
        ...state.googleIntegration,
        spreadsheetName: name,
        lastSyncedAt: `Hari ini, ${formatTimeNow()}`,
      },
    }));
  },

  disconnectGoogle: () => {
    set((state) => ({
      googleIntegration: {
        ...state.googleIntegration,
        status: "disconnected",
        accountEmail: undefined,
        lastSyncedAt: undefined,
      },
    }));
    get().addLog(
      "Anda",
      "Memutus integrasi Google",
      "Sinkronisasi Google Sheets dan pemantauan Gmail dimatikan."
    );
  },

  importSalesFromSheet: () => {
    const state = get();
    const validRows = state.googleIntegration.sheetRows.filter(
      (r) => r.status === "valid"
    );
    const skippedCount = state.googleIntegration.sheetRows.length - validRows.length;

    for (const row of validRows) {
      const menu = state.menuItems.find(
        (m) => m.name.toLowerCase() === row.itemName.toLowerCase()
      );
      if (menu && typeof row.quantity === "number") {
        get().saveDailySales(row.date, [
          { menuItemId: menu.id, quantity: row.quantity },
        ]);
      }
    }

    set((s) => ({
      googleIntegration: {
        ...s.googleIntegration,
        lastSyncedAt: `Hari ini, ${formatTimeNow()}`,
      },
    }));

    get().addLog(
      "Restoka",
      "Mengimpor penjualan dari Google Sheets",
      `${validRows.length} baris berhasil diimpor, ${skippedCount} baris dilewati karena perlu diperbaiki.`
    );

    return { importedCount: validRows.length, skippedCount };
  },

  dismissGmailAlert: () => {
    set((state) => ({
      googleIntegration: {
        ...state.googleIntegration,
        gmailAlert: state.googleIntegration.gmailAlert
          ? { ...state.googleIntegration.gmailAlert, dismissed: true }
          : null,
      },
    }));
  },
}));
