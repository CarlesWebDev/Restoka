"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ClipboardList,
  Coffee,
  LayoutDashboard,
  Menu,
  Package,
  PanelLeftOpen,
  Plus,
  Sparkles,
  TrendingUp,
  Truck,
  User,
} from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { RestokaLogo } from "@/components/restoka/restoka-logo";
import { authClient } from "@/lib/auth-client";
import {
  api,
  ApiClientError,
  RESTOKA_BREADCRUMB_EVENT,
  RESTOKA_SHELL_REFRESH_EVENT,
} from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  showBadge?: boolean;
  extraActivePaths?: string[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/stok", label: "Stok", icon: Package },
  { href: "/penjualan", label: "Penjualan", icon: TrendingUp },
  { href: "/produk", label: "Produk", icon: Coffee },
  { href: "/pemasok", label: "Pemasok", icon: Truck },
  { href: "/pesanan", label: "Pesanan", icon: ClipboardList },
  {
    href: "/usulan",
    label: "Agen AI",
    icon: Sparkles,
    showBadge: true,
    extraActivePaths: ["/riwayat-aktivitas"],
  },
];

interface BreadcrumbSegment {
  label: string;
  href?: string;
}

export interface AppShellProps {
  children: React.ReactNode;
  breadcrumbOverride?: string;
}

function getUserInitial(name?: string | null, email?: string | null): string {
  const source = (name?.trim() || email?.trim() || "P").toUpperCase();
  return source.charAt(0) || "P";
}

export function AppShell({ children, breadcrumbOverride }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending: isSessionPending } = authClient.useSession();

  const [businessName, setBusinessName] = React.useState("Usaha Saya");
  const [activeProposalCount, setActiveProposalCount] = React.useState(0);
  const [detailBreadcrumbState, setDetailBreadcrumbState] = React.useState<{
    pathname: string;
    label: string | null;
  } | null>(null);
  const [shellRefreshTick, setShellRefreshTick] = React.useState(0);

  const detailBreadcrumb =
    detailBreadcrumbState?.pathname === pathname
      ? detailBreadcrumbState.label
      : null;

  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = React.useState(false);
  const [renameDialogOpen, setRenameDialogOpen] = React.useState(false);
  const [draftBusinessName, setDraftBusinessName] = React.useState("Usaha Saya");
  const [savingBusinessName, setSavingBusinessName] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

  const quickAddRef = React.useRef<HTMLDivElement>(null);
  const accountMenuRef = React.useRef<HTMLDivElement>(null);

  const skipAuthRedirect = breadcrumbOverride === "Tidak ditemukan";

  React.useEffect(() => {
    if (!skipAuthRedirect && !isSessionPending && !session) {
      router.replace("/masuk");
    }
  }, [skipAuthRedirect, isSessionPending, session, router]);

  React.useEffect(() => {
    if (!session) return;
    let cancelled = false;

    Promise.all([api.getCafe(), api.getProposals()])
      .then(([cafe, proposals]) => {
        if (cancelled) return;
        setBusinessName(cafe.name);
        setActiveProposalCount(proposals.length);
      })
      .catch(() => {
        // Silently ignore transient shell header fetch errors; page-level queries handle auth/errors.
      });

    return () => {
      cancelled = true;
    };
  }, [session, pathname, shellRefreshTick]);

  React.useEffect(() => {
    function handleRefresh() {
      setShellRefreshTick((tick) => tick + 1);
    }
    function handleBreadcrumb(event: Event) {
      const custom = event as CustomEvent<string | null>;
      setDetailBreadcrumbState({
        pathname,
        label: custom.detail ?? null,
      });
    }
    window.addEventListener(RESTOKA_SHELL_REFRESH_EVENT, handleRefresh);
    window.addEventListener(RESTOKA_BREADCRUMB_EVENT, handleBreadcrumb);
    return () => {
      window.removeEventListener(RESTOKA_SHELL_REFRESH_EVENT, handleRefresh);
      window.removeEventListener(RESTOKA_BREADCRUMB_EVENT, handleBreadcrumb);
    };
  }, [pathname]);

  React.useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (quickAddRef.current && !quickAddRef.current.contains(target)) {
        setQuickAddOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setQuickAddOpen(false);
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const breadcrumbs: BreadcrumbSegment[] = React.useMemo(() => {
    if (breadcrumbOverride) {
      return [{ label: breadcrumbOverride }];
    }

    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
      return [{ label: "Dashboard" }];
    }
    if (pathname === "/stok" || pathname.startsWith("/stok/")) {
      return [{ label: "Stok" }];
    }
    if (pathname === "/produk" || pathname.startsWith("/produk/")) {
      return [{ label: "Produk" }];
    }
    if (pathname === "/penjualan" || pathname.startsWith("/penjualan/")) {
      return [{ label: "Penjualan" }];
    }
    if (pathname === "/pemasok") {
      return [{ label: "Pemasok" }];
    }
    if (pathname.startsWith("/pemasok/")) {
      return [
        { label: "Pemasok", href: "/pemasok" },
        { label: detailBreadcrumb ?? "Detail" },
      ];
    }
    if (pathname === "/usulan") {
      return [{ label: "Usulan" }];
    }
    if (pathname.startsWith("/usulan/")) {
      return [
        { label: "Usulan", href: "/usulan" },
        { label: detailBreadcrumb ?? "Detail" },
      ];
    }
    if (
      pathname === "/riwayat-aktivitas" ||
      pathname.startsWith("/riwayat-aktivitas/")
    ) {
      return [
        { label: "Usulan", href: "/usulan" },
        { label: "Riwayat aktivitas" },
      ];
    }
    if (pathname === "/pesanan") {
      return [{ label: "Pesanan" }];
    }
    if (pathname.startsWith("/pesanan/")) {
      return [
        { label: "Pesanan", href: "/pesanan" },
        { label: detailBreadcrumb ?? "Detail" },
      ];
    }
    if (
      pathname === "/integrasi-google" ||
      pathname.startsWith("/integrasi-google/")
    ) {
      return [{ label: "Integrasi Google" }];
    }

    return [{ label: "Ringkasan" }];
  }, [breadcrumbOverride, pathname, detailBreadcrumb]);

  async function handleSaveBusinessName(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = draftBusinessName.trim();
    if (!cleaned) {
      toast.error("Nama usaha tidak boleh kosong.");
      return;
    }

    setSavingBusinessName(true);
    try {
      const updated = await api.updateCafe(cleaned);
      setBusinessName(updated.name);
      setRenameDialogOpen(false);
      toast.success(`Nama usaha diperbarui menjadi "${updated.name}".`);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : "Gagal memperbarui nama usaha. Coba lagi.";
      toast.error(message);
    } finally {
      setSavingBusinessName(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setAccountMenuOpen(false);
    try {
      await authClient.signOut();
    } catch {
      // Proceed to sign-in screen even if signOut returned an error.
    } finally {
      setSigningOut(false);
      router.replace("/masuk");
    }
  }

  function isNavItemActive(item: NavItem): boolean {
    if (breadcrumbOverride) return false;
    if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
      return true;
    }
    if (item.extraActivePaths) {
      return item.extraActivePaths.some(
        (extra) => pathname === extra || pathname.startsWith(`${extra}/`)
      );
    }
    return false;
  }

  const userName = session?.user?.name?.trim() || "Pemilik";
  const userEmail = session?.user?.email?.trim() || "";
  const userInitial = getUserInitial(session?.user?.name, session?.user?.email);

  function renderNavLinks(collapsed: boolean, onNavigate?: () => void) {
    return (
      <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const isActive = isNavItemActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium transition-colors",
                collapsed && "justify-center px-2",
                isActive
                  ? "bg-[#0F6B6F] text-white font-semibold"
                  : "text-[#334849] hover:bg-[#EEF2F2] hover:text-[#102A2C]"
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  isActive
                    ? "text-white"
                    : "text-[#526465] group-hover:text-[#102A2C]"
                )}
              />
              {!collapsed && <span className="truncate flex-1">{item.label}</span>}
              {item.showBadge && activeProposalCount > 0 && (
                <span
                  className={cn(
                    "inline-flex items-center justify-center rounded-full text-[11px] font-semibold tabular-nums leading-none",
                    isActive
                      ? "bg-white text-[#0F6B6F]"
                      : "bg-[#DCEAE8] text-[#0F6B6F]",
                    collapsed
                      ? "size-4 absolute top-1 right-1"
                      : "min-w-5 h-5 px-1.5"
                  )}
                  aria-label={`${activeProposalCount} usulan aktif`}
                >
                  {activeProposalCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="min-h-screen bg-[#EAF4F3] text-[#102A2C] flex flex-col">
      {/* Top bar — pure solid white */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#DCE4E3]">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden text-[#102A2C]"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu className="size-5" />
            </Button>

            <Link
              href="/dashboard"
              className="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <RestokaLogo size="sm" />
            </Link>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 min-w-0"
            >
              {breadcrumbs.map((segment, index) => (
                <React.Fragment key={`${segment.label}-${index}`}>
                  <span
                    className="text-[#8A9798] select-none text-sm shrink-0"
                    aria-hidden="true"
                  >
                    /
                  </span>
                  {segment.href ? (
                    <Link
                      href={segment.href}
                      className="text-sm font-medium text-[#526465] hover:text-[#102A2C] transition-colors truncate"
                    >
                      {segment.label}
                    </Link>
                  ) : (
                    <span className="text-sm font-medium text-[#102A2C] truncate">
                      {segment.label}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick action (+) menu */}
            <div className="relative" ref={quickAddRef}>
              <button
                type="button"
                onClick={() => {
                  setQuickAddOpen((prev) => !prev);
                  setAccountMenuOpen(false);
                }}
                aria-label="Aksi cepat"
                aria-expanded={quickAddOpen}
                aria-haspopup="menu"
                className="inline-flex size-9 items-center justify-center rounded-full bg-[#0F6B6F] text-white hover:bg-[#0C575A] active:bg-[#0A4447] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Plus className="size-4" />
              </button>

              {quickAddOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-[#DCE4E3] bg-white p-1.5 shadow-sm z-40"
                >
                  <Link
                    href="/stok?tambah=1"
                    role="menuitem"
                    onClick={() => setQuickAddOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#102A2C] hover:bg-[#EEF2F2] transition-colors"
                  >
                    <Package className="size-4 text-[#0F6B6F]" />
                    Tambah barang
                  </Link>
                  <Link
                    href="/penjualan?catat=1"
                    role="menuitem"
                    onClick={() => setQuickAddOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#102A2C] hover:bg-[#EEF2F2] transition-colors"
                  >
                    <TrendingUp className="size-4 text-[#0F6B6F]" />
                    Catat penjualan
                  </Link>
                  <Link
                    href="/usulan?cek=1"
                    role="menuitem"
                    onClick={() => setQuickAddOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#102A2C] hover:bg-[#EEF2F2] transition-colors"
                  >
                    <Sparkles className="size-4 text-[#0F6B6F]" />
                    Periksa stok AI
                  </Link>
                </div>
              )}
            </div>

            {/* Account menu — circular 36px icon-only white button */}
            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen((prev) => !prev);
                  setQuickAddOpen(false);
                }}
                aria-label="Menu akun"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="inline-flex size-9 items-center justify-center rounded-full bg-white border border-[#DCE4E3] text-[#526465] hover:bg-[#F7FAFA] hover:text-[#102A2C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <User className="size-4" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#DCE4E3] bg-white p-2 shadow-sm z-40"
                >
                  <div className="px-3 py-2">
                    <p className="text-sm font-semibold text-[#102A2C] truncate">
                      {businessName}
                    </p>
                    <p className="text-xs text-[#526465] truncate">
                      {userEmail || userName}
                    </p>
                  </div>
                  <div className="my-1.5 h-px bg-[#DCE4E3]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setDraftBusinessName(businessName);
                      setRenameDialogOpen(true);
                    }}
                    className="flex w-full items-center rounded-xl px-3 py-2 text-sm text-[#102A2C] hover:bg-[#EEF2F2] transition-colors text-left"
                  >
                    Ubah nama usaha
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="flex w-full items-center rounded-xl px-3 py-2 text-sm text-[#102A2C] hover:bg-[#F7FAFA] transition-colors text-left disabled:opacity-60"
                  >
                    {signingOut ? "Keluar..." : "Keluar"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Body with floating white sidebar + main */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1 gap-6 px-4 py-5 lg:px-6">
        {/* Desktop collapsible sidebar */}
        <aside
          className={cn(
            "hidden lg:flex flex-col shrink-0 self-start sticky top-[4.75rem] rounded-2xl border border-[#DCE4E3] bg-white p-3 transition-[width] duration-200 min-h-[calc(100vh-6rem)]",
            sidebarCollapsed ? "w-[72px]" : "w-60"
          )}
        >
          {/* Tutup menu button at the VERY TOP of the sidebar */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className={cn(
              "mb-2 flex items-center gap-3 rounded-full px-3.5 py-2 text-sm font-medium text-[#526465] hover:bg-[#EEF2F2] hover:text-[#102A2C] transition-colors",
              sidebarCollapsed && "justify-center px-2"
            )}
            aria-label={sidebarCollapsed ? "Buka menu samping" : "Tutup menu"}
            title={sidebarCollapsed ? "Buka menu" : "Tutup menu"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" />
            ) : (
              <>
                <Menu className="size-4 shrink-0" />
                <span>Tutup menu</span>
              </>
            )}
          </button>

          <div className="flex-1 flex flex-col gap-1 relative">
            {renderNavLinks(sidebarCollapsed)}
          </div>

          {/* Clean user footer at bottom — no border-t, no gray wrapper */}
          <div
            className={cn(
              "mt-6 flex items-center gap-2.5 px-2 py-1",
              sidebarCollapsed && "justify-center px-0"
            )}
          >
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#102A2C] text-white text-xs font-semibold">
              {userInitial}
            </span>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#102A2C] leading-tight truncate">
                  {userName}
                </p>
                <p className="text-xs text-[#526465] truncate">
                  {businessName}
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* Main page content */}
        <main className="flex-1 min-w-0">{children}</main>
      </div>

      {/* Mobile Sheet Drawer */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="w-72 p-0 bg-white flex flex-col">
          <SheetHeader className="border-b border-[#DCE4E3] px-4 py-4">
            <SheetTitle>
              <RestokaLogo size="sm" />
            </SheetTitle>
          </SheetHeader>

          <div className="flex-1 p-3 overflow-y-auto">
            {renderNavLinks(false, () => setMobileMenuOpen(false))}
          </div>

          <div className="p-4">
            <div className="flex items-center gap-2.5 px-1">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[#102A2C] text-white text-xs font-semibold">
                {userInitial}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#102A2C] leading-tight truncate">
                  {userName}
                </p>
                <p className="text-xs text-[#526465] truncate">
                  {businessName}
                </p>
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Rename Business Dialog */}
      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl border border-[#DCE4E3] bg-white">
          <form onSubmit={(e) => void handleSaveBusinessName(e)}>
            <DialogHeader>
              <DialogTitle className="text-[#102A2C]">
                Ubah nama usaha
              </DialogTitle>
              <DialogDescription className="text-[#526465]">
                Nama usaha akan ditampilkan di aplikasi dan pesan WhatsApp ke
                pemasok.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <label
                htmlFor="restoka-business-name"
                className="block text-sm font-medium text-[#102A2C] mb-1.5"
              >
                Nama usaha
              </label>
              <Input
                id="restoka-business-name"
                value={draftBusinessName}
                onChange={(e) => setDraftBusinessName(e.target.value)}
                placeholder="Contoh: Kopi Pagi Nusantara"
                className="h-10 bg-[#F7FAFA] border-[#DCE4E3]"
                disabled={savingBusinessName}
                autoFocus
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={savingBusinessName}
                onClick={() => setRenameDialogOpen(false)}
                className="rounded-full border-0 bg-[#EEF2F2] px-5 text-[#102A2C] hover:bg-[#DCE4E3]"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={savingBusinessName}
                className="rounded-full bg-[#0F6B6F] px-5 text-white hover:bg-[#0C575A]"
              >
                {savingBusinessName ? "Menyimpan..." : "Simpan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
