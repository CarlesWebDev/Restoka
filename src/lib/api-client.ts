"use client";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export type ApiUom = "ml" | "gram" | "pcs";
export type ApiStockStatus = "critical" | "low" | "safe";
export type ApiOrderStatus =
  | "draft"
  | "approved"
  | "sent"
  | "out_of_stock"
  | "replaced"
  | "rejected";
export type ApiProposalType = "out_of_stock" | "price_increase" | "low_stock";
export type ApiProposalOptionType = "order" | "substitute" | "menu_change";
export type ApiAgentActor = "agent" | "owner";

export interface ApiCafe {
  id: string;
  name: string;
}

export interface ApiSubstitute {
  ingredientId: string;
  name: string;
  stockQty: number;
  ratioPercent: number;
  note: string | null;
}

export interface ApiIngredient {
  id: string;
  name: string;
  uom: ApiUom;
  stockQty: number;
  leadTimeDays: number;
  shelfLifeDays: number;
  dailyUsage: number | null;
  daysLeft: number | null;
  status: ApiStockStatus | null;
  stockUpdatedAt: string;
  substitutes: ApiSubstitute[];
}

export interface ApiSupplierPrice {
  ingredientId: string;
  ingredientName: string;
  packSize: number;
  pricePerPack: number;
  minOrderPacks: number;
  effectiveAt: string;
}

export interface ApiSupplier {
  id: string;
  name: string;
  phone: string;
  shippingCost: number;
  prices: ApiSupplierPrice[];
}

export interface ApiRecipeLine {
  ingredientId: string;
  name: string;
  uom: ApiUom;
  qtyPerServing: number;
}

export interface ApiMenuItem {
  id: string;
  name: string;
  price: number;
  recipe: ApiRecipeLine[];
}

export interface ApiDailySale {
  date: string;
  menuItemId: string;
  servings: number;
}

export interface ApiOrderItem {
  ingredientId: string;
  name: string;
  uom: ApiUom;
  packSize: number;
  packs: number;
  pricePerPack: number;
}

export interface ApiPurchaseOrder {
  id: string;
  supplierId: string;
  supplierName: string;
  proposalOptionId: string | null;
  replacesOrderId: string | null;
  status: ApiOrderStatus;
  version: number;
  shippingCost: number;
  note: string | null;
  items: ApiOrderItem[];
  totalCost: number;
  approvedAt: string | null;
  sentAt: string | null;
}

export interface ApiProposalSummary {
  id: string;
  type: ApiProposalType;
  ingredientId: string;
  ingredientName: string;
  summary: string;
  createdAt: string;
}

export interface ApiProposalOption {
  id: string;
  type: ApiProposalOptionType;
  supplierId: string | null;
  ingredientId: string | null;
  orderQty: number | null;
  expectedWasteQty: number | null;
  totalCost: number | null;
  explanation: string;
  isRecommended: boolean;
  orders: ApiPurchaseOrder[];
}

export interface ApiProposalDetail extends ApiProposalSummary {
  supplierMessage: string | null;
  options: ApiProposalOption[];
}

export interface ApiAgentLog {
  id: string;
  actor: ApiAgentActor;
  action: string;
  detail: Record<string, unknown> | null;
  proposalId: string | null;
  purchaseOrderId: string | null;
  createdAt: string;
}

export interface ApiAgentStep {
  tool: string;
  ok: boolean;
}

export interface ApiAgentResult {
  runId: string;
  status: "action_proposed" | "no_action_needed" | "out_of_scope";
  proposalId: string | null;
  draftOrder: ApiPurchaseOrder | null;
  summary: string;
  steps: ApiAgentStep[];
}

export interface AgentRunPayload {
  supplierMessage?: string;
  sourceOrderId?: string;
  excludeSupplierId?: string;
  priceSupplierId?: string;
  stream?: boolean;
}

export type AgentStreamEvent =
  | { event: "start"; data: { runId: string } }
  | {
      event: "step";
      data: {
        type: "step";
        tool: string;
        status: "running" | "ok" | "error";
      };
    }
  | { event: "done"; data: { result: ApiAgentResult } }
  | { event: "error"; data: { code: string; message: string } };

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

async function parseErrorResponse(response: Response): Promise<ApiClientError> {
  let code = "INTERNAL";
  let message = "Terjadi kesalahan. Silakan coba lagi.";

  try {
    const body = (await response.json()) as ApiErrorBody;
    if (body?.error?.code) {
      code = body.error.code;
    }
    if (body?.error?.message) {
      message = body.error.message;
    }
  } catch {
    if (response.status === 401) {
      code = "UNAUTHENTICATED";
      message = "Sesi kamu sudah berakhir. Silakan masuk lagi.";
    } else if (response.status === 404) {
      code = "NOT_FOUND";
      message = "Data tidak ditemukan.";
    }
  }

  return new ApiClientError(response.status, code, message);
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as T;
}

export const api = {
  // Cafe
  async getCafe(): Promise<ApiCafe> {
    const data = await requestJson<{ cafe: ApiCafe }>("/api/cafe");
    return data.cafe;
  },

  async updateCafe(name: string): Promise<ApiCafe> {
    const data = await requestJson<{ cafe: ApiCafe }>("/api/cafe", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    return data.cafe;
  },

  // Ingredients (Stock)
  async getIngredients(): Promise<ApiIngredient[]> {
    const data = await requestJson<{ ingredients: ApiIngredient[] }>(
      "/api/ingredients"
    );
    return data.ingredients;
  },

  async createIngredient(input: {
    name: string;
    uom: ApiUom;
    stockQty: number;
    leadTimeDays: number;
    shelfLifeDays: number;
  }): Promise<ApiIngredient> {
    const data = await requestJson<{ ingredient: ApiIngredient }>(
      "/api/ingredients",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.ingredient;
  },

  async updateIngredient(
    id: string,
    input: Partial<{
      name: string;
      stockQty: number;
      leadTimeDays: number;
      shelfLifeDays: number;
    }>
  ): Promise<ApiIngredient> {
    const data = await requestJson<{ ingredient: ApiIngredient }>(
      `/api/ingredients/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return data.ingredient;
  },

  // Suppliers
  async getSuppliers(): Promise<ApiSupplier[]> {
    const data = await requestJson<{ suppliers: ApiSupplier[] }>(
      "/api/suppliers"
    );
    return data.suppliers;
  },

  async createSupplier(input: {
    name: string;
    phone: string;
    shippingCost: number;
  }): Promise<ApiSupplier> {
    const data = await requestJson<{ supplier: ApiSupplier }>(
      "/api/suppliers",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.supplier;
  },

  async updateSupplier(
    id: string,
    input: Partial<{
      name: string;
      phone: string;
      shippingCost: number;
    }>
  ): Promise<ApiSupplier> {
    const data = await requestJson<{ supplier: ApiSupplier }>(
      `/api/suppliers/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return data.supplier;
  },

  async setSupplierPrice(
    supplierId: string,
    input: {
      ingredientId: string;
      packSize: number;
      pricePerPack: number;
      minOrderPacks: number;
    }
  ): Promise<ApiSupplier> {
    const data = await requestJson<{ supplier: ApiSupplier }>(
      `/api/suppliers/${encodeURIComponent(supplierId)}/prices`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.supplier;
  },

  // Menu items
  async getMenuItems(): Promise<ApiMenuItem[]> {
    const data = await requestJson<{ menuItems: ApiMenuItem[] }>(
      "/api/menu-items"
    );
    return data.menuItems;
  },

  async createMenuItem(input: {
    name: string;
    price: number;
    recipe: { ingredientId: string; qtyPerServing: number }[];
  }): Promise<ApiMenuItem> {
    const data = await requestJson<{ menuItem: ApiMenuItem }>(
      "/api/menu-items",
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return data.menuItem;
  },

  async updateMenuItem(
    id: string,
    input: Partial<{
      name: string;
      price: number;
      recipe: { ingredientId: string; qtyPerServing: number }[];
    }>
  ): Promise<ApiMenuItem> {
    const data = await requestJson<{ menuItem: ApiMenuItem }>(
      `/api/menu-items/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return data.menuItem;
  },

  // Sales
  async getSales(): Promise<ApiDailySale[]> {
    const data = await requestJson<{ sales: ApiDailySale[] }>("/api/sales");
    return data.sales;
  },

  async saveSales(input: {
    date: string;
    sales: { menuItemId: string; servings: number }[];
  }): Promise<{
    date: string;
    sales: { menuItemId: string; servings: number }[];
  }> {
    return requestJson("/api/sales", {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },

  // Sample data
  async fillSampleData(): Promise<{ sentOrderId: string }> {
    return requestJson<{ sentOrderId: string }>("/api/sample-data", {
      method: "POST",
    });
  },

  // Proposals
  async getProposals(): Promise<ApiProposalSummary[]> {
    const data = await requestJson<{ proposals: ApiProposalSummary[] }>(
      "/api/proposals"
    );
    return data.proposals;
  },

  async getProposal(id: string): Promise<ApiProposalDetail> {
    const data = await requestJson<{ proposal: ApiProposalDetail }>(
      `/api/proposals/${encodeURIComponent(id)}`
    );
    return data.proposal;
  },

  // Purchase orders
  async getOrders(): Promise<ApiPurchaseOrder[]> {
    const data = await requestJson<{ orders: ApiPurchaseOrder[] }>(
      "/api/purchase-orders"
    );
    return data.orders;
  },

  async getOrder(id: string): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      `/api/purchase-orders/${encodeURIComponent(id)}`
    );
    return data.order;
  },

  async createOrder(proposalOptionId: string): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      "/api/purchase-orders",
      {
        method: "POST",
        body: JSON.stringify({ proposalOptionId }),
      }
    );
    return data.order;
  },

  async updateOrder(
    id: string,
    input: {
      version: number;
      note?: string | null;
      items?: { ingredientId: string; packs: number }[];
    }
  ): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      `/api/purchase-orders/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return data.order;
  },

  async approveOrder(id: string, version: number): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      `/api/purchase-orders/${encodeURIComponent(id)}/approve`,
      {
        method: "POST",
        body: JSON.stringify({ version }),
      }
    );
    return data.order;
  },

  async rejectOrder(id: string, version: number): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      `/api/purchase-orders/${encodeURIComponent(id)}/reject`,
      {
        method: "POST",
        body: JSON.stringify({ version }),
      }
    );
    return data.order;
  },

  async sendOrder(
    id: string,
    version: number
  ): Promise<{ order: ApiPurchaseOrder; whatsappUrl: string }> {
    return requestJson<{ order: ApiPurchaseOrder; whatsappUrl: string }>(
      `/api/purchase-orders/${encodeURIComponent(id)}/send`,
      {
        method: "POST",
        body: JSON.stringify({ version }),
      }
    );
  },

  async markOrderOutOfStock(
    id: string,
    version: number
  ): Promise<ApiPurchaseOrder> {
    const data = await requestJson<{ order: ApiPurchaseOrder }>(
      `/api/purchase-orders/${encodeURIComponent(id)}/out-of-stock`,
      {
        method: "POST",
        body: JSON.stringify({ version }),
      }
    );
    return data.order;
  },

  // Agent logs
  async getAgentLogs(proposalId?: string): Promise<ApiAgentLog[]> {
    const query = proposalId
      ? `?proposalId=${encodeURIComponent(proposalId)}`
      : "";
    const data = await requestJson<{ logs: ApiAgentLog[] }>(
      `/api/agent-logs${query}`
    );
    return data.logs;
  },
};

export async function streamAgentRun(
  payload: AgentRunPayload,
  onEvent?: (event: AgentStreamEvent) => void
): Promise<ApiAgentResult> {
  const response = await fetch("/api/agent", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ ...payload, stream: true }),
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (!response.body) {
    throw new ApiClientError(
      500,
      "INTERNAL",
      "Stream agen tidak tersedia dari server."
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: ApiAgentResult | null = null;

  const processBlock = (rawBlock: string) => {
    const block = rawBlock.trim();
    if (!block) return;

    let eventName = "";
    const dataLines: string[] = [];

    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) {
        eventName = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim());
      }
    }

    if (!eventName || dataLines.length === 0) return;

    const parsed = JSON.parse(dataLines.join("\n")) as unknown;

    if (eventName === "start") {
      onEvent?.({ event: "start", data: parsed as { runId: string } });
    } else if (eventName === "step") {
      onEvent?.({
        event: "step",
        data: parsed as {
          type: "step";
          tool: string;
          status: "running" | "ok" | "error";
        },
      });
    } else if (eventName === "done") {
      const doneData = parsed as { result: ApiAgentResult };
      finalResult = doneData.result;
      onEvent?.({ event: "done", data: doneData });
    } else if (eventName === "error") {
      const errData = parsed as { code?: string; message?: string };
      const code = errData.code ?? "INTERNAL";
      const message = errData.message ?? "Terjadi kesalahan. Coba lagi sebentar.";
      onEvent?.({ event: "error", data: { code, message } });
      throw new ApiClientError(500, code, message);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: !done });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          processBlock(part);
        }
      }
      if (done) {
        if (buffer.trim()) {
          processBlock(buffer);
        }
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!finalResult) {
    throw new ApiClientError(
      500,
      "INTERNAL",
      "Koneksi terputus sebelum agen selesai."
    );
  }

  return finalResult;
}

function getIndonesiaDateString(daysAgo: number): string {
  const now = new Date();
  const jakartaMs = now.getTime() + 7 * 60 * 60 * 1000 - daysAgo * 86_400_000;
  return new Date(jakartaMs).toISOString().slice(0, 10);
}

async function ensureIngredient(input: {
  name: string;
  uom: ApiUom;
  stockQty: number;
  leadTimeDays: number;
  shelfLifeDays: number;
}): Promise<ApiIngredient> {
  try {
    return await api.createIngredient(input);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "NAME_TAKEN") {
      const all = await api.getIngredients();
      const existing = all.find(
        (item) => item.name.toLowerCase() === input.name.toLowerCase()
      );
      if (existing) return existing;
    }
    throw error;
  }
}

async function ensureSupplier(input: {
  name: string;
  phone: string;
  shippingCost: number;
}): Promise<ApiSupplier> {
  try {
    return await api.createSupplier(input);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "NAME_TAKEN") {
      const all = await api.getSuppliers();
      const existing = all.find(
        (item) => item.name.toLowerCase() === input.name.toLowerCase()
      );
      if (existing) return existing;
    }
    throw error;
  }
}

async function ensureMenuItem(input: {
  name: string;
  price: number;
  recipe: { ingredientId: string; qtyPerServing: number }[];
}): Promise<ApiMenuItem> {
  try {
    return await api.createMenuItem(input);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "NAME_TAKEN") {
      const all = await api.getMenuItems();
      const existing = all.find(
        (item) => item.name.toLowerCase() === input.name.toLowerCase()
      );
      if (existing) return existing;
    }
    throw error;
  }
}

/**
 * Seeds the exact docs/briefing.md cafe dataset via real API calls.
 * Uses POST /api/sample-data when the cafe is empty (which also creates the
 * sent order to Pemasok C), and falls back to idempotent individual API calls
 * tolerating 409 NAME_TAKEN if the cafe already has data.
 */
export async function seedBriefingCafeData(): Promise<{
  sentOrderId: string | null;
}> {
  try {
    const res = await api.fillSampleData();
    notifyShellRefresh();
    return { sentOrderId: res.sentOrderId };
  } catch (error) {
    if (
      !(
        error instanceof ApiClientError &&
        (error.code === "NOT_EMPTY" || error.status === 404)
      )
    ) {
      throw error;
    }
  }

  const susuUht = await ensureIngredient({
    name: "Susu UHT",
    uom: "ml",
    stockQty: 24_000,
    leadTimeDays: 1,
    shelfLifeDays: 5,
  });

  const [supplierA, supplierB, supplierC] = await Promise.all([
    ensureSupplier({
      name: "Pemasok A",
      phone: "6200000000001",
      shippingCost: 0,
    }),
    ensureSupplier({
      name: "Pemasok B",
      phone: "6200000000002",
      shippingCost: 15_000,
    }),
    ensureSupplier({
      name: "Pemasok C",
      phone: "6200000000003",
      shippingCost: 10_000,
    }),
  ]);

  await Promise.all([
    api.setSupplierPrice(supplierA.id, {
      ingredientId: susuUht.id,
      packSize: 1000,
      pricePerPack: 18_000,
      minOrderPacks: 60,
    }),
    api.setSupplierPrice(supplierB.id, {
      ingredientId: susuUht.id,
      packSize: 1000,
      pricePerPack: 19_500,
      minOrderPacks: 1,
    }),
    api.setSupplierPrice(supplierC.id, {
      ingredientId: susuUht.id,
      packSize: 1000,
      pricePerPack: 17_500,
      minOrderPacks: 12,
    }),
  ]);

  const kopiSusu = await ensureMenuItem({
    name: "Kopi Susu",
    price: 22_000,
    recipe: [{ ingredientId: susuUht.id, qtyPerServing: 200 }],
  });

  for (const daysAgo of [2, 1, 0]) {
    await api.saveSales({
      date: getIndonesiaDateString(daysAgo),
      sales: [{ menuItemId: kopiSusu.id, servings: 60 }],
    });
  }

  notifyShellRefresh();
  return { sentOrderId: null };
}

// Shell coordination events
export const RESTOKA_SHELL_REFRESH_EVENT = "restoka:shell-refresh";
export const RESTOKA_BREADCRUMB_EVENT = "restoka:breadcrumb";

export function notifyShellRefresh(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(RESTOKA_SHELL_REFRESH_EVENT));
  }
}

export function setBreadcrumbDetail(label: string | null): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<string | null>(RESTOKA_BREADCRUMB_EVENT, { detail: label })
    );
  }
}

// Formatting helpers
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "—";
  }
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat("id-ID").format(abs);
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatNumber(
  value: number | null | undefined,
  maxFractionDigits = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatPhoneDisplay(phone: string | null | undefined): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("62") && digits.length >= 10) {
    const rest = digits.slice(2);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 7);
    const p3 = rest.slice(7);
    return p3 ? `+62 ${p1}-${p2}-${p3}` : `+62 ${p1}-${p2}`;
  }
  return phone;
}

export function formatShortDate(isoOrYmd: string | null | undefined): string {
  if (!isoOrYmd) return "—";
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)
      ? new Date(`${isoOrYmd}T00:00:00+07:00`)
      : new Date(isoOrYmd);
  if (Number.isNaN(date.getTime())) return isoOrYmd;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
