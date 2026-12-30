import type {
  AgentLog,
  DailySaleRecord,
  Ingredient,
  MenuItem,
  Proposal,
  PurchaseOrder,
  Supplier,
} from "@/lib/mock-store";
import type { PresetData } from "./index";

function pastDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export const GROCERY_INGREDIENTS: Ingredient[] = [
  {
    id: "ing-beras",
    name: "Beras 5 kg",
    unit: "karung",
    currentStock: 12,
    dailyUsage: 6,
    leadTimeDays: 1,
    shelfLifeDays: 90,
    soldDirectly: true,
    unitPrice: 74000,
  },
  {
    id: "ing-minyak",
    name: "Minyak Goreng 1 L",
    unit: "botol",
    currentStock: 48,
    dailyUsage: 8,
    leadTimeDays: 1,
    shelfLifeDays: 180,
    soldDirectly: true,
    unitPrice: 18500,
  },
  {
    id: "ing-telur",
    name: "Telur Ayam",
    unit: "kg",
    currentStock: 15,
    dailyUsage: 5,
    leadTimeDays: 1,
    shelfLifeDays: 14,
    soldDirectly: true,
    unitPrice: 29000,
  },
];

export const GROCERY_MENU_ITEMS: MenuItem[] = [
  {
    id: "menu-beras",
    name: "Beras 5 kg",
    price: 74000,
    recipes: [{ ingredientId: "ing-beras", quantity: 1 }],
  },
  {
    id: "menu-minyak",
    name: "Minyak Goreng 1 L",
    price: 18500,
    recipes: [{ ingredientId: "ing-minyak", quantity: 1 }],
  },
  {
    id: "menu-telur",
    name: "Telur Ayam 1 kg",
    price: 29000,
    recipes: [{ ingredientId: "ing-telur", quantity: 1 }],
  },
];

export const GROCERY_SUPPLIERS: Supplier[] = [
  {
    id: "sup-grosir-jaya",
    name: "Agen Sembako Jaya",
    whatsapp: "6200000000011",
    shippingCost: 20000,
    prices: [
      {
        ingredientId: "ing-beras",
        packSize: 1,
        packUnit: "karung",
        pricePerPack: 66000,
        minOrderPacks: 10,
        effectiveAt: "28 Des 2026",
      },
      {
        ingredientId: "ing-minyak",
        packSize: 12,
        packUnit: "dus",
        pricePerPack: 192000,
        minOrderPacks: 2,
        effectiveAt: "28 Des 2026",
      },
    ],
  },
  {
    id: "sup-grosir-makmur",
    name: "Distributor Makmur",
    whatsapp: "6200000000012",
    shippingCost: 0,
    prices: [
      {
        ingredientId: "ing-beras",
        packSize: 1,
        packUnit: "karung",
        pricePerPack: 65000,
        minOrderPacks: 40,
        effectiveAt: "28 Des 2026",
      },
      {
        ingredientId: "ing-telur",
        packSize: 10,
        packUnit: "peti",
        pricePerPack: 255000,
        minOrderPacks: 1,
        effectiveAt: "28 Des 2026",
      },
    ],
  },
];

export const GROCERY_PROPOSALS: Proposal[] = [
  {
    id: "prop-low-beras",
    trigger: "low_stock",
    status: "active",
    ingredientId: "ing-beras",
    ingredientName: "Beras 5 kg",
    title: "Stok Beras 5 kg tersisa 2 hari",
    summary:
      "Penjualan rata-rata 6 karung/hari. Disarankan pesan 24 karung ke Agen Sembako Jaya untuk kebutuhan 4 hari.",
    needDays: 4,
    createdAt: "Hari ini, 08:10",
    options: [
      {
        id: "opt-beras-jaya",
        supplierId: "sup-grosir-jaya",
        supplierName: "Agen Sembako Jaya",
        packs: 24,
        packSize: 1,
        packUnit: "karung",
        unitPrice: 66000,
        shippingCost: 20000,
        totalCost: 1604000,
        wasteAmount: 0,
        wasteUnit: "karung",
        recommended: true,
        reason: "Sesuai kebutuhan 4 hari tanpa menumpuk modal di gudang.",
      },
      {
        id: "opt-beras-makmur",
        supplierId: "sup-grosir-makmur",
        supplierName: "Distributor Makmur",
        packs: 40,
        packSize: 1,
        packUnit: "karung",
        unitPrice: 65000,
        shippingCost: 0,
        totalCost: 2600000,
        wasteAmount: 0,
        wasteUnit: "karung",
        recommended: false,
        reason: "Minimal pesan 40 karung membutuhkan modal lebih besar di awal.",
      },
    ],
  },
];

export const GROCERY_PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    id: "po-grocery-1",
    code: "PO-101",
    ingredientId: "ing-telur",
    ingredientName: "Telur Ayam",
    supplierId: "sup-grosir-makmur",
    supplierName: "Distributor Makmur",
    supplierWhatsapp: "6200000000012",
    packs: 2,
    packSize: 10,
    packUnit: "peti",
    unitPrice: 255000,
    shippingCost: 0,
    totalCost: 510000,
    status: "sent",
    createdAt: "Kemarin, 11:00",
    updatedAt: "Kemarin, 11:15",
  },
];

export const GROCERY_AGENT_LOGS: AgentLog[] = [
  {
    id: "log-g-1",
    actor: "Restoka",
    action: "Mendeteksi stok kritis",
    detail:
      "Beras 5 kg tersisa 12 karung (cukup 2 hari pada penjualan 6 karung/hari).",
    timestamp: "Hari ini, 08:10",
  },
];

export function createGroceryPreset(): PresetData {
  const dailySales: DailySaleRecord[] = [
    {
      date: pastDateISO(1),
      entries: [
        { menuItemId: "menu-beras", quantity: 6 },
        { menuItemId: "menu-minyak", quantity: 8 },
        { menuItemId: "menu-telur", quantity: 5 },
      ],
    },
    {
      date: pastDateISO(2),
      entries: [
        { menuItemId: "menu-beras", quantity: 6 },
        { menuItemId: "menu-minyak", quantity: 8 },
        { menuItemId: "menu-telur", quantity: 5 },
      ],
    },
  ];

  return {
    ingredients: structuredClone(GROCERY_INGREDIENTS),
    menuItems: structuredClone(GROCERY_MENU_ITEMS),
    dailySales,
    suppliers: structuredClone(GROCERY_SUPPLIERS),
    proposals: structuredClone(GROCERY_PROPOSALS),
    purchaseOrders: structuredClone(GROCERY_PURCHASE_ORDERS),
    agentLogs: structuredClone(GROCERY_AGENT_LOGS),
  };
}
