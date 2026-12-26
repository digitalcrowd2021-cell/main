import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Home,
  WalletMinimal,
  Wallet,
  Repeat,
  Banknote,
  QrCode,
  ReceiptText,
  UserRound,
  Settings,
  LogOut,
  Loader2,
  Bell,
  LayoutGrid,
  BadgeCheck,
  IdCard,
} from "lucide-react";
import { FullPageLoader, PullToRefresh } from "@/components/ui/loading";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MemberAvatar } from "@/components/member/member-avatar";
import { AppLockSetupDialog } from "@/components/member/app-lock-setup-dialog";
import { NotificationPermissionPrompt } from "@/components/member/notification-permission-prompt";
import { AppUpdatePrompt } from "@/components/member/app-update-prompt";
import { initPushListeners, parseNotificationRoute } from "@/lib/push-notifications";
import { isAndroidNative, UnityAppLock, type AppLockStatus } from "@/lib/android-app-lock";
import { UnityNavigation, useAndroidBackNavigation } from "@/lib/android-navigation";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useMemberProfile, useMemberSignOut } from "@/hooks/use-member-portal";
import { memberTransferApi } from "@/lib/fund-transfers.functions";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/member/dashboard", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard },
  { to: "/member/savings", label: "Savings", shortLabel: "Savings", icon: WalletMinimal },
  { to: "/member/fund-transfer", search: { tab: "scan-pay" }, label: "Scan & Pay", shortLabel: "Scan & Pay", icon: QrCode },
  { to: "/member/fd", label: "Fixed Deposit", shortLabel: "FD", icon: Wallet },
  { to: "/member/rd", label: "Deposits", shortLabel: "Deposits", icon: Repeat },
  { to: "/member/loan", label: "Loan", shortLabel: "Loan", icon: Banknote },
  { to: "/member/payment-history", label: "Payments", shortLabel: "Payments", icon: ReceiptText },
  { to: "/member/notifications", label: "Notifications", shortLabel: "Alerts", icon: Bell },
  { to: "/member/id-card", label: "My ID Card", shortLabel: "ID Card", icon: IdCard },
  { to: "/member/profile", label: "My Profile", shortLabel: "Profile", icon: UserRound },
  { to: "/member/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

const BOTTOM_TABS = [
  { to: "/member/dashboard", label: "Home", icon: Home, position: "left" as const },
  { to: "/member/savings", label: "Savings", icon: WalletMinimal, position: "left" as const },
  { to: "/member/fund-transfer", search: { tab: "scan-pay" }, label: "Scan & Pay", icon: QrCode, position: "center" as const },
  { to: "/member/loan", label: "Loans", icon: Banknote, position: "right" as const },
] as const;

const MORE_PATHS = ["/member/payment-history", "/member/notifications", "/member/id-card", "/member/fd", "/member/rd", "/member/profile", "/member/settings"];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getPageTitle(pathname: string, firstName?: string): string {
  if (pathname === "/member/dashboard") {
    return `${getGreeting()}${firstName ? `, ${firstName}` : ""}`;
  }
  const match = NAV.find((n) => n.to === pathname);
  return match?.label ?? "Member Portal";
}

export function MemberShell({ children }: { children: React.ReactNode }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [appLockStatus, setAppLockStatus] = useState<AppLockStatus | null>(null);
  const [androidChecked, setAndroidChecked] = useState(() => !isAndroidNative());
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  useAndroidBackNavigation({
    onRequestExit: () => setExitConfirmOpen(true),
  });
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const mainRef = useRef<HTMLElement>(null);
  const prevPathRef = useRef(pathname);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profile = useMemberProfile();
  const signOut = useMemberSignOut();

  const notifQuery = useQuery({
    queryKey: ["member-notifications"],
    queryFn: memberTransferApi.notifications,
    enabled: Boolean(profile.data?.member?.id),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    const resetScroll = () => {
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      }
      if (typeof document !== "undefined") {
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
      if (mainRef.current) {
        mainRef.current.scrollTop = 0;
        mainRef.current.querySelectorAll<HTMLElement>("[data-scroll-container]").forEach((el) => {
          el.scrollTop = 0;
        });
      }
    };

    resetScroll();
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame(resetScroll) : 0;
    return () => {
      if (raf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(raf);
    };
  }, [pathname]);

  useEffect(() => {
    if (!profile.data?.member?.id) return;
    void initPushListeners(
      profile.data.member.id,
      (path) => {
        const target = parseNotificationRoute(path);
        void navigate({ to: target.to as never, ...(target.search ? { search: target.search as never } : {}) });
      },
      () => {
        void queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
        void queryClient.invalidateQueries({ queryKey: ["member-notifications-center"] });
      },
    ).catch(() => console.warn("[push] Unable to initialize notifications"));
  }, [profile.data?.member?.id, navigate, queryClient]);

  useEffect(() => {
    if (!isAndroidNative()) return;
    let active = true;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    UnityAppLock.getStatus()
      .then((s) => {
        if (!active) return;
        setAppLockStatus(s);
        setAndroidChecked(true);
      })
      .catch(() => {
        if (active) setAndroidChecked(true);
      });

    UnityAppLock.addListener("lockStateChanged", (s) => {
      if (!active) return;
      setAppLockStatus(s);
    })
      .then((h) => {
        listenerHandle = h;
      })
      .catch(() => {});

    return () => {
      active = false;
      void listenerHandle?.remove();
    };
  }, [queryClient]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  const member = profile.data?.member;
  const societyShort = "Unity Co-operative Society";
  const firstName = member?.full_name ? String(member.full_name).trim().split(/\s+/)[0] : undefined;
  const pageTitle = getPageTitle(pathname, firstName);
  const unreadCount = notifQuery.data?.unreadCount ?? 0;
  const isMoreActive = MORE_PATHS.includes(pathname);

  if (!androidChecked || (profile.isLoading && !profile.data)) {
    return <FullPageLoader message="Loading your Member Portal…" />;
  }

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#191B23] md:flex">
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 bg-white border-r border-[#D5DCE8] p-4 flex-col justify-between sticky top-0 h-dvh">
        <div className="flex flex-col gap-4 overflow-y-auto pr-1">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#0B4ED9] to-[#5B3DF5] p-1 shadow-xs">
              <img src="/Cslogo.webp" alt="Unity Portal" className="h-full w-full rounded-[8px] bg-white object-contain p-0.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold leading-[22px] text-[#191B23]">Unity Portal</p>
              <p className="truncate text-[12px] leading-[16px] text-[#434655]">Member Banking</p>
            </div>
          </div>

          <nav aria-label="Main menu">
            <ul className="flex flex-col gap-1">
              {NAV.map((item) => (
                <li key={item.to}>
                  <NavItem item={item} active={pathname === item.to} />
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="pt-4 border-t border-[#D5DCE8] flex items-center justify-between gap-3">
          <Link to="/member/profile" className="flex items-center gap-3 min-w-0 hover:opacity-90">
            <MemberAvatar
              name={member?.full_name}
              photo={member?.photo_data_url}
              className="size-10 border border-[#D5DCE8] shrink-0"
            />
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-[20px] text-[#191B23]">
                {member?.full_name ?? "Member"}
              </p>
              <p className="truncate font-mono text-[13px] font-medium leading-[18px] text-[#434655] tabular-nums">
                {member?.member_number ?? "UCS"}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            aria-label="Sign out"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#434655] transition-colors hover:bg-[#F3F5FB] hover:text-rose-600 disabled:opacity-50"
          >
            {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop Header */}
        <header className="hidden md:flex items-center justify-between gap-6 border-b border-[#D5DCE8] bg-white px-8 py-5">
          <div className="min-w-0">
            <p className="text-[12px] leading-[16px] text-[#434655]">{societyShort}</p>
            <h1 className="truncate text-[22px] font-bold leading-[28px] tracking-[-0.25px] text-[#191B23]">
              {pageTitle}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5DCE8] bg-[#F3F5FB] px-3 py-1.5 font-mono text-[13px] font-medium text-[#434655] tabular-nums">
              Member ID: {member?.member_number ?? "Member"}
            </span>
            <Link
              to="/member/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D5DCE8] bg-white text-[#191B23] transition-colors hover:bg-[#F3F5FB]"
            >
              <Bell className="size-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#BA1A1A] px-1.5 text-[11px] font-medium text-white tabular-nums">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        {/* Mobile Sticky Banking Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#E5ECF6]/80 bg-[#F4F7FC]/95 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
          <div className="mx-auto flex items-center justify-between gap-3 px-3.5 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <Link to="/member/profile" className="relative shrink-0">
                <MemberAvatar
                  name={member?.full_name}
                  photo={member?.photo_data_url}
                  className="size-10 border-2 border-white shadow-sm"
                />
                <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-[#1D4ED8] text-white ring-2 ring-[#F4F7FC]">
                  <BadgeCheck className="size-3" />
                </span>
              </Link>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-[#64748B]">{societyShort}</p>
                <p className="truncate text-base font-bold tracking-tight text-[#0F2357]">{pageTitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/member/notifications"
                aria-label="Notifications"
                className="relative grid size-10 place-items-center rounded-full border border-[#E2E8F0] bg-white text-[#0F2357] shadow-xs transition-colors hover:bg-slate-50"
              >
                <Bell className="size-4.5" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-4 text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </header>

        <main ref={mainRef} className="mx-auto w-full max-w-7xl flex-1 px-3.5 pb-28 pt-4 sm:px-6 md:p-8">
          <PullToRefresh
            onRefresh={() =>
              queryClient.invalidateQueries({
                predicate: (q) => String(q.queryKey[0] ?? "").startsWith("member"),
              })
            }
          >
            {children}
          </PullToRefresh>
        </main>
      </div>

      {isAndroidNative() &&
        appLockStatus &&
        member?.id &&
        appLockStatus.boundUserId === member.id &&
        !appLockStatus.configured &&
        !appLockStatus.setupDismissed && (
          <AppLockSetupDialog
            open
            userId={member.id}
            onComplete={(next) => setAppLockStatus(next)}
          />
        )}

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-[#E5ECF6] bg-white/95 px-1 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(15,35,95,0.08)] md:hidden">
        {BOTTOM_TABS.map((item) => {
          const active = pathname === item.to;
          if (item.position === "center") {
            return (
              <Link
                key={item.to}
                to={item.to}
                search={("search" in item ? item.search : undefined) as never}
                className="flex flex-col items-center justify-center gap-0.5 pb-1 text-[11px] font-semibold transition-transform active:scale-95"
              >
                <span className="-mt-6 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#1D4ED8] text-white shadow-md ring-4 ring-white">
                  <item.icon className="size-5" />
                </span>
                <span className={cn("max-w-full truncate px-0.5", active ? "text-[#1D4ED8]" : "text-[#1D4ED8]")}>
                  {item.label}
                </span>
              </Link>
            );
          }
          return (
            <Link
              key={item.to}
              to={item.to}
              search={("search" in item ? item.search : undefined) as never}
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition-all",
                  active
                    ? "bg-[#EFF4FF] text-[#1D4ED8]"
                    : "text-[#64748B]",
                )}
              >
                <item.icon className="size-4" />
              </span>
              <span className={cn("max-w-full truncate px-0.5", active ? "font-semibold text-[#1D4ED8]" : "text-[#64748B]")}>
                {item.label}
              </span>
            </Link>
          );
        })}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition-all",
                  isMoreActive
                    ? "bg-[#EFF4FF] text-[#1D4ED8]"
                    : "text-[#64748B]",
                )}
              >
                <LayoutGrid className="size-4" />
              </span>
              <span className={cn(isMoreActive ? "font-semibold text-[#1D4ED8]" : "text-[#64748B]")}>More</span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl px-4 pb-8 pt-5">
            <SheetTitle className="text-base font-bold text-[#0F2357]">More Services &amp; Account</SheetTitle>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {NAV.filter((n) => MORE_PATHS.includes(n.to)).map((item) => {
                const active = pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-2 rounded-2xl border p-3.5 text-center text-xs font-medium transition-colors",
                      active
                        ? "border-[#1D4ED8]/30 bg-[#EEF3FF] text-[#1D4ED8]"
                        : "border-[#E5ECF6] bg-white text-[#0F2357] hover:bg-slate-50",
                    )}
                  >
                    <item.icon className="size-5 text-[#1D4ED8]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                className="flex flex-col items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-center text-xs font-medium text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50"
              >
                {signingOut ? <Loader2 className="size-5 animate-spin" /> : <LogOut className="size-5" />}
                <span>{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
      <NotificationPermissionPrompt />
      <AppUpdatePrompt />
      <Dialog open={exitConfirmOpen} onOpenChange={setExitConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Exit Unity Credit?</DialogTitle>
            <DialogDescription>Are you sure you want to exit the application?</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setExitConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setExitConfirmOpen(false);
                void UnityNavigation.exitApp();
              }}
            >
              Exit App
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NavItem({
  item,
  active,
  onClick,
}: {
  item: (typeof NAV)[number];
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={item.to}
      search={("search" in item ? item.search : undefined) as never}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] leading-[18px] transition-colors duration-150",
        active
          ? "bg-[#DCE1FF] font-semibold text-[#0039A8]"
          : "font-medium text-[#434655] hover:bg-[#F3F5FB] hover:text-[#191B23]",
      )}
    >
      <item.icon className={cn("size-4.5", active ? "text-[#0039A8]" : "text-[#434655]")} />
      {item.label}
    </Link>
  );
}
