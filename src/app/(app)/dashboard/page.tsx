"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ClipboardList,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { cn } from "cn";
import {
  api,
  ApiClientError,
  formatDateTime,
  formatNumber,
  formatRupiah,
  type ApiAgentLog,
  type ApiDailySale,
  type ApiIngredient,
  type ApiMenuItem,
  type ApiOrderStatus,
  type ApiProposalSummary,
  type ApiPurchaseOrder,
  type ApiStockStatus,
} from "@/lib/api-client";
import { DashboardPageSkeleton } from "@/components/restoka/page-skeletons";

interface DashboardData {
  ingredients: ApiIngredient[];
  proposals: ApiProposalSummary[];
  orders: ApiPurchaseOrder[];
  sales: ApiDailySale[];
  menuItems: ApiMenuItem[];
  agentLogs: ApiAgentLog[];
}

const STOCK_PRIORITY: Record<string, number> = {
  critical: 0,
  low: 1,
  safe: 2,
};

const ORDER_PRIORITY: Record<string, number> = {
  draft: 0,
  approved: 1,
  sent: 2,
};

const ACTION_LABELS: Record<string, string> = {
  parse_supplier_message: "Membaca pesan pemasok",
  check_stock: "Memeriksa stok bahan",
  compare_suppliers: "Membandingkan opsi pemasok",
  calculate_menu_impact: "Menghitung dampak ke harga menu",
  create_proposal: "Membuat usulan pengadaan",
  create_purchase_order_draft: "Menyiapkan draf pesanan",
  order_created: "Membuat draf pesanan",
  order_updated: "Mengubah draf pesanan",
  order_approved: "Menyetujui pesanan",
  order_rejected: "Menolak pesanan",
  order_sent: "Mengirim pesanan ke pemasok",
  order_out_of_stock: "Menandai stok pemasok habis",
  stock_updated: "Memperbarui jumlah stok",
  sales_recorded: "Mencatat penjualan harian",
  supplier_price_updated: "Memperbarui harga pemasok",
  sample_data_loaded: "Mengisi data contoh usaha",
};

function formatActionLabel(action: string): string {
  if (action in ACTION_LABELS) {
    return ACTION_LABELS[action];
  }
  const cleaned = action.replace(/[_-]+/g, " ").trim();
  if (!cleaned) return "Aktivitas tercatat";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function formatAxisDate(ymd: string): string {
  const date = new Date(`${ymd}T00:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return ymd;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(date);
}

function stockBadgeMeta(status: ApiStockStatus | null): {
  label: string;
  className: string;
} {
  if (status === "critical") {
    return {
      label: "Kritis",
      className: "bg-[#FDECE7] border-[#F4C9BC] text-[#A63817]",
    };
  }
  if (status === "low") {
    return {
      label: "Menipis",
      className: "bg-[#FEF6E6] border-[#F2DBA8] text-[#8E5B10]",
    };
  }
  if (status === "safe") {
    return {
      label: "Aman",
      className: "bg-[#DCEAE8] border-[#B8D6D3] text-[#0F6B6F]",
    };
  }
  return {
    label: "Belum dihitung",
    className: "bg-[#EEF2F2] border-[#DCE4E3] text-[#526465]",
  };
}

function orderBadgeMeta(status: ApiOrderStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "draft":
      return {
        label: "Draf",
        className: "bg-[#EEF2F2] border-[#DCE4E3] text-[#334849]",
      };
    case "approved":
      return {
        label: "Disetujui",
        className: "bg-[#DCEAE8] border-[#B8D6D3] text-[#0F6B6F]",
      };
    case "sent":
      return {
        label: "Terkirim",
        className: "bg-[#E7F2F8] border-[#C5DFEE] text-[#1D5B7A]",
      };
    case "out_of_stock":
      return {
        label: "Stok habis",
        className: "bg-[#FDECE7] border-[#F4C9BC] text-[#A63817]",
      };
    case "replaced":
      return {
        label: "Diganti",
        className: "bg-[#EEF2F2] border-[#DCE4E3] text-[#526465]",
      };
    case "rejected":
      return {
        label: "Ditolak",
        className: "bg-[#FDECE7] border-[#F4C9BC] text-[#A63817]",
      };
  }
}

function summarizeOrderItems(order: ApiPurchaseOrder): string {
  if (order.items.length === 0) return "Belum ada barang";
  const first = order.items[0];
  const base = `${first.name} · ${formatNumber(first.packs, 0)} pak`;
  if (order.items.length === 1) return base;
  return `${base} +${order.items.length - 1} lainnya`;
}

export default function DashboardPage() {
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const [
          ingredients,
          proposals,
          orders,
          sales,
          menuItems,
          agentLogs,
        ] = await Promise.all([
          api.getIngredients(),
          api.getProposals(),
          api.getOrders(),
          api.getSales(),
          api.getMenuItems(),
          api.getAgentLogs(),
        ]);
        if (!active) return;
        setData({
          ingredients,
          proposals,
          orders,
          sales,
          menuItems,
          agentLogs,
        });
        setError(null);
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat ringkasan dashboard. Silakan coba lagi.";
        setError(message);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleRetry = () => {
    setError(null);
    setIsLoading(true);
    setReloadTick((prev) => prev + 1);
  };

  if (isLoading && !data) {
    return <DashboardPageSkeleton />;
  }

  if (error && !data) {
    return (
      <section className="rounded-2xl border border-[#F4C9BC] bg-white p-8 text-center">
        <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-[#FDECE7] text-[#C9461F]">
          <AlertCircle className="size-5" strokeWidth={1.75} />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#102A2C]">
          Dashboard belum bisa dimuat
        </h1>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#526465]">
          {error}
        </p>
        <div className="mt-5 flex justify-center">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-sm font-medium text-white transition-colors hover:bg-[#0C575A]"
          >
            Coba lagi
          </button>
        </div>
      </section>
    );
  }

  const ingredients = data?.ingredients ?? [];
  const proposals = data?.proposals ?? [];
  const orders = data?.orders ?? [];
  const sales = data?.sales ?? [];
  const menuItems = data?.menuItems ?? [];
  const agentLogs = data?.agentLogs ?? [];

  // 1. Critical ingredients
  const criticalIngredients = ingredients
    .filter((item) => item.status === "critical")
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
  const firstCritical = criticalIngredients[0];
  const criticalSubtext = firstCritical
    ? firstCritical.daysLeft !== null
      ? `${firstCritical.name} · ${formatNumber(firstCritical.daysLeft)} hari lagi`
      : firstCritical.name
    : "Semua stok aman";

  // 2. Active proposals
  const activeProposalsCount = proposals.length;
  const proposalSubtext =
    activeProposalsCount > 0 ? "Menunggu keputusan Anda" : "Belum ada usulan";

  // 3. Running orders (draft | approved | sent)
  const runningOrders = orders
    .filter(
      (o) =>
        o.status === "draft" || o.status === "approved" || o.status === "sent"
    )
    .sort(
      (a, b) =>
        (ORDER_PRIORITY[a.status] ?? 9) - (ORDER_PRIORITY[b.status] ?? 9)
    );
  const draftCount = runningOrders.filter((o) => o.status === "draft").length;
  const approvedCount = runningOrders.filter(
    (o) => o.status === "approved"
  ).length;
  const sentCount = runningOrders.filter((o) => o.status === "sent").length;
  const runningBreakdownParts: string[] = [];
  if (draftCount > 0) runningBreakdownParts.push(`${draftCount} draf`);
  if (approvedCount > 0)
    runningBreakdownParts.push(`${approvedCount} disetujui`);
  if (sentCount > 0) runningBreakdownParts.push(`${sentCount} terkirim`);
  const runningOrdersSubtext =
    runningBreakdownParts.length > 0
      ? runningBreakdownParts.join(", ")
      : "Belum ada pesanan berjalan";

  // 4. 7-day revenue & chart data
  const priceByMenuId = new Map<string, number>();
  for (const item of menuItems) {
    priceByMenuId.set(item.id, item.price);
  }

  const dailyTotalsMap = new Map<
    string,
    { date: string; revenue: number; servings: number }
  >();
  for (const sale of sales) {
    const unitPrice = priceByMenuId.get(sale.menuItemId) ?? 0;
    const current = dailyTotalsMap.get(sale.date) ?? {
      date: sale.date,
      revenue: 0,
      servings: 0,
    };
    current.revenue += sale.servings * unitPrice;
    current.servings += sale.servings;
    dailyTotalsMap.set(sale.date, current);
  }

  const recentDays = Array.from(dailyTotalsMap.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .reverse();

  const totalRevenue7d = recentDays.reduce((sum, day) => sum + day.revenue, 0);
  const totalServings7d = recentDays.reduce(
    (sum, day) => sum + day.servings,
    0
  );
  const maxDailyRevenue = Math.max(
    ...recentDays.map((day) => day.revenue),
    1
  );

  // Attention stock list (top 4 sorted by urgency)
  const attentionIngredients = [...ingredients]
    .sort((a, b) => {
      const pa = a.status ? (STOCK_PRIORITY[a.status] ?? 3) : 3;
      const pb = b.status ? (STOCK_PRIORITY[b.status] ?? 3) : 3;
      if (pa !== pb) return pa - pb;
      return (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity);
    })
    .slice(0, 4);

  // Top 4 actionable orders
  const topOrders = runningOrders.slice(0, 4);

  // Top 5 recent activity logs
  const recentLogs = agentLogs.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Header card */}
      <section className="rounded-2xl border border-[#DCE4E3] bg-white px-6 py-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[#102A2C]">
              Dashboard
            </h1>
            <p className="mt-1 text-[13px] text-[#526465]">
              Ringkasan stok, penjualan, usulan agen, dan pesanan usaha Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/penjualan?catat=1"
              className="inline-flex h-9 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[13px] font-medium text-[#102A2C] transition-colors hover:bg-[#F4F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F]"
            >
              Catat penjualan
            </Link>
            <Link
              href="/usulan?cek=1"
              className="inline-flex h-9 items-center justify-center rounded-full bg-[#0F6B6F] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0C575A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F6B6F] focus-visible:ring-offset-2"
            >
              Cek stok
            </Link>
          </div>
        </div>
      </section>

      {/* 4 KPI stat cards */}
      <section
        aria-label="Ringkasan angka utama"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {/* 1. Barang kritis */}
        <div className="rounded-2xl border border-[#DCE4E3] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#526465]">
              Barang kritis
            </span>
            <span
              className={cn(
                "inline-flex size-8 items-center justify-center rounded-full",
                criticalIngredients.length > 0
                  ? "bg-[#FDECE7] text-[#A63817]"
                  : "bg-[#EEF2F2] text-[#526465]"
              )}
            >
              <AlertTriangle className="size-4" strokeWidth={1.75} />
            </span>
          </div>
          <p
            className={cn(
              "mt-3 text-2xl font-bold tracking-tight tabular-nums",
              criticalIngredients.length > 0
                ? "text-[#A63817]"
                : "text-[#102A2C]"
            )}
          >
            {formatNumber(criticalIngredients.length, 0)}
          </p>
          <p className="mt-1 truncate text-[12px] text-[#526465] tabular-nums">
            {criticalSubtext}
          </p>
        </div>

        {/* 2. Usulan aktif */}
        <div className="rounded-2xl border border-[#DCE4E3] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#526465]">
              Usulan aktif
            </span>
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#DCEAE8] text-[#0F6B6F]">
              <Sparkles className="size-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#0F6B6F] tabular-nums">
            {formatNumber(activeProposalsCount, 0)}
          </p>
          <p className="mt-1 truncate text-[12px] text-[#526465]">
            {proposalSubtext}
          </p>
        </div>

        {/* 3. Pesanan berjalan */}
        <div className="rounded-2xl border border-[#DCE4E3] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#526465]">
              Pesanan berjalan
            </span>
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#EEF2F2] text-[#334849]">
              <ClipboardList className="size-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#102A2C] tabular-nums">
            {formatNumber(runningOrders.length, 0)}
          </p>
          <p className="mt-1 truncate text-[12px] text-[#526465] tabular-nums">
            {runningOrdersSubtext}
          </p>
        </div>

        {/* 4. Omzet 7 hari */}
        <div className="rounded-2xl border border-[#DCE4E3] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-[#526465]">
              Omzet 7 hari
            </span>
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#DCEAE8] text-[#0F6B6F]">
              <TrendingUp className="size-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-[#102A2C] tabular-nums">
            {formatRupiah(totalRevenue7d)}
          </p>
          <p className="mt-1 truncate text-[12px] text-[#526465] tabular-nums">
            {totalServings7d > 0
              ? `${formatNumber(totalServings7d, 0)} porsi terjual`
              : "Belum ada penjualan"}
          </p>
        </div>
      </section>

      {/* Middle 2-col row: Tren omzet harian (8) + Stok perlu perhatian (4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Tren omzet harian */}
        <div className="lg:col-span-8 rounded-2xl border border-[#DCE4E3] bg-white p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#102A2C]">
                Tren omzet harian
              </h2>
              <p className="mt-0.5 text-[12px] text-[#526465]">
                Omzet hingga 7 hari penjualan terbaru
              </p>
            </div>
            {recentDays.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-[#EEF2F2] px-3 py-1 text-[11px] font-medium text-[#334849] tabular-nums">
                {recentDays.length} hari tercatat
              </span>
            )}
          </div>

          {recentDays.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE4E3] bg-[#F7FAFA] px-6 py-12 text-center">
              <p className="text-[14px] font-semibold text-[#102A2C]">
                Belum ada data penjualan
              </p>
              <p className="mt-1 max-w-sm text-[12px] text-[#526465]">
                Catat penjualan harian agar Restoka dapat menghitung tren omzet
                dan sisa hari stok bahan Anda.
              </p>
              <Link
                href="/penjualan?catat=1"
                className="mt-4 inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#EEF2F2]"
              >
                Catat penjualan
              </Link>
            </div>
          ) : (
            <div className="mt-6">
              <div
                className="grid h-56 items-end gap-3 border-b border-[#DCE4E3] pb-3 pt-4"
                style={{
                  gridTemplateColumns: `repeat(${recentDays.length}, minmax(0, 1fr))`,
                }}
              >
                {recentDays.map((day, idx) => {
                  const isLatest = idx === recentDays.length - 1;
                  const pct = Math.max(
                    8,
                    Math.round((day.revenue / maxDailyRevenue) * 100)
                  );
                  return (
                    <div
                      key={day.date}
                      className="group flex h-full flex-col items-center justify-end gap-2"
                      title={`${formatAxisDate(day.date)}: ${formatRupiah(day.revenue)} (${formatNumber(day.servings, 0)} porsi)`}
                    >
                      <span className="text-[11px] font-medium text-[#526465] tabular-nums opacity-0 transition-opacity group-hover:opacity-100 whitespace-nowrap">
                        {formatRupiah(day.revenue)}
                      </span>
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          className={cn(
                            "w-full max-w-[52px] rounded-t-xl transition-colors",
                            isLatest
                              ? "bg-[#0F6B6F] group-hover:bg-[#0C575A]"
                              : "bg-[#DCEAE8] group-hover:bg-[#B8D6D3]"
                          )}
                          style={{ height: `${pct}%` }}
                          role="img"
                          aria-label={`${formatAxisDate(day.date)}: ${formatRupiah(day.revenue)}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                className="mt-2.5 grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${recentDays.length}, minmax(0, 1fr))`,
                }}
              >
                {recentDays.map((day, idx) => {
                  const isLatest = idx === recentDays.length - 1;
                  return (
                    <div key={day.date} className="text-center">
                      <span
                        className={cn(
                          "text-[11px] tabular-nums",
                          isLatest
                            ? "font-semibold text-[#102A2C]"
                            : "text-[#526465]"
                        )}
                      >
                        {formatAxisDate(day.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Stok perlu perhatian */}
        <div className="lg:col-span-4 rounded-2xl border border-[#DCE4E3] bg-white p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#102A2C]">
              Stok perlu perhatian
            </h2>
            <Link
              href="/stok"
              className="text-[12px] font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline"
            >
              Lihat semua
            </Link>
          </div>

          {attentionIngredients.length === 0 ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE4E3] bg-[#F7FAFA] px-4 py-8 text-center">
              <p className="text-[13px] font-semibold text-[#102A2C]">
                Belum ada bahan tercatat
              </p>
              <p className="mt-1 text-[12px] text-[#526465]">
                Tambahkan bahan baku untuk mulai memantau sisa hari stok.
              </p>
              <Link
                href="/stok"
                className="mt-4 inline-flex h-8 items-center justify-center rounded-full border border-[#DCE4E3] bg-white px-4 text-[12px] font-medium text-[#102A2C] transition-colors hover:bg-[#EEF2F2]"
              >
                Buka stok
              </Link>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#DCE4E3]">
              {attentionIngredients.map((item) => {
                const badge = stockBadgeMeta(item.status);
                const maxDays = Math.max(
                  item.shelfLifeDays || 7,
                  item.leadTimeDays + 5,
                  7
                );
                const barPercent =
                  item.daysLeft !== null
                    ? Math.min(
                        100,
                        Math.max(6, Math.round((item.daysLeft / maxDays) * 100))
                      )
                    : 0;
                const isWarn =
                  item.status === "critical" || item.status === "low";

                return (
                  <div
                    key={item.id}
                    className="py-3.5 first:pt-1 last:pb-0 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-[#102A2C]">
                        {item.name}
                      </span>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {item.daysLeft !== null ? (
                      <>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EEF2F2]">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              isWarn ? "bg-[#D1522B]" : "bg-[#0F6B6F]"
                            )}
                            style={{ width: `${barPercent}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#526465] tabular-nums">
                          <span>
                            Sisa {formatNumber(item.stockQty, 0)} {item.uom}
                          </span>
                          <span className="font-medium text-[#334849]">
                            {formatNumber(item.daysLeft)} hari lagi
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-[#526465] tabular-nums">
                        <span>
                          Sisa {formatNumber(item.stockQty, 0)} {item.uom}
                        </span>
                        <span>Belum ada pemakaian</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bottom 2-col row: Pesanan butuh tindakan (6) + Aktivitas terbaru (6) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Pesanan butuh tindakan */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCE4E3] bg-white p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#102A2C]">
              Pesanan butuh tindakan
            </h2>
            <Link
              href="/pesanan"
              className="text-[12px] font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline"
            >
              Lihat pesanan
            </Link>
          </div>

          {topOrders.length === 0 ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE4E3] bg-[#F7FAFA] px-4 py-8 text-center">
              <p className="text-[13px] font-semibold text-[#102A2C]">
                Belum ada pesanan berjalan
              </p>
              <p className="mt-1 text-[12px] text-[#526465]">
                Draf atau pesanan aktif ke pemasok akan tampil di sini.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#DCE4E3]">
              {topOrders.map((order) => {
                const badge = orderBadgeMeta(order.status);
                return (
                  <Link
                    key={order.id}
                    href={`/pesanan/${order.id}`}
                    className="flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-0 transition-colors hover:bg-[#F7FAFA] -mx-2 px-2 rounded-xl"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#102A2C]">
                        {order.supplierName}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-[#526465] tabular-nums">
                        {summarizeOrderItems(order)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[13px] font-semibold text-[#102A2C] tabular-nums">
                        {formatRupiah(order.totalCost)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Aktivitas terbaru */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCE4E3] bg-white p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-[#102A2C]">
              Aktivitas terbaru
            </h2>
            <Link
              href="/riwayat-aktivitas"
              className="text-[12px] font-semibold text-[#0F6B6F] hover:text-[#0C575A] underline-offset-4 hover:underline"
            >
              Riwayat aktivitas
            </Link>
          </div>

          {recentLogs.length === 0 ? (
            <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE4E3] bg-[#F7FAFA] px-4 py-8 text-center">
              <p className="text-[13px] font-semibold text-[#102A2C]">
                Belum ada aktivitas tercatat
              </p>
              <p className="mt-1 text-[12px] text-[#526465]">
                Jejak pemeriksaan stok dan keputusan pesanan akan muncul di
                sini.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-[#DCE4E3]">
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 py-3.5 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-[#102A2C]">
                      {formatActionLabel(log.action)}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#526465]">
                      {log.actor === "agent" ? "Restoka" : "Anda"}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#526465] tabular-nums whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
