import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  WalletMinimal,
  Wallet,
  Repeat,
  Banknote,
  ArrowLeftRight,
  ReceiptText,
  UserRound,
  Settings,
  LogOut,
  Loader2,
  Bell,
  LayoutGrid,
  BadgeCheck,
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
import { isAndroidNative, UnityAppLock, type AppLockStatus } from "@/lib/android-app-lock";
import { useMemberProfile, useMemberSignOut } from "@/hooks/use-member-portal";
import { memberTransferApi } from "@/lib/fund-transfers.functions";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/member/dashboard", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard },
  { to: "/member/savings", label: "Savings", shortLabel: "Savings", icon: WalletMinimal },
  { to: "/member/fund-transfer", label: "Fund Transfer", shortLabel: "Transfer", icon: ArrowLeftRight },
  { to: "/member/fd", label: "Fixed Deposit", shortLabel: "FD", icon: Wallet },
  { to: "/member/rd", label: "RD Account", shortLabel: "RD", icon: Repeat },
  { to: "/member/loan", label: "Loan", shortLabel: "Loan", icon: Banknote },
  { to: "/member/payment-history", label: "Payments", shortLabel: "Payments", icon: ReceiptText },
  { to: "/member/profile", label: "My Profile", shortLabel: "Profile", icon: UserRound },
  { to: "/member/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

const BOTTOM_TABS = [
  { to: "/member/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/member/savings", label: "Savings", icon: WalletMinimal },
  { to: "/member/fund-transfer", label: "Transfer", icon: ArrowLeftRight },
  { to: "/member/payment-history", label: "Payments", icon: ReceiptText },
] as const;

const MORE_PATHS = ["/member/fd", "/member/rd", "/member/loan", "/member/profile", "/member/settings"];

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
  const pathname = useRouterState({ select: (s) => s.location.pathname });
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
    if (!isAndroidNative()) return;
    let active = true;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    UnityAppLock.getStatus()
      .then((s) => {
        if (!active) return;
        setAppLockStatus(s);
        if (s.isLocked) {
          queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "member-me" });
        }
        setAndroidChecked(true);
      })
      .catch(() => {
        if (active) setAndroidChecked(true);
      });

    UnityAppLock.addListener("lockStateChanged", (s) => {
      if (!active) return;
      setAppLockStatus(s);
      if (s.isLocked) {
        queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "member-me" });
      } else {
        void queryClient.invalidateQueries();
      }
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

  useEffect(() => {
    if (!isAndroidNative()) return;
    const memberId = profile.data?.member?.id;
    if (!memberId) return;
    if (appLockStatus?.boundUserId === memberId) return;

    let active = true;
    UnityAppLock.setActiveAccount({ userId: memberId })
      .then((s) => {
        if (active) setAppLockStatus(s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.data?.member?.id, appLockStatus?.boundUserId]);

  useEffect(() => {
    if (!isAndroidNative()) return;
    if (!appLockStatus?.enabled || appLockStatus.isLocked || appLockStatus.inactivityTimeoutSeconds <= 0) return;

    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void UnityAppLock.lockNow();
      }, appLockStatus.inactivityTimeoutSeconds * 1000);
    };

    resetTimer();
    const events = ["touchstart", "click", "keydown"] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [appLockStatus?.enabled, appLockStatus?.isLocked, appLockStatus?.inactivityTimeoutSeconds]);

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
  const unreadCount = (notifQuery.data ?? []).filter((n) => !n.is_read).length;
  const isMoreActive = MORE_PATHS.includes(pathname);

  if (!androidChecked || (profile.isLoading && !profile.data)) {
    return <FullPageLoader message="Loading your Member Portal…" />;
  }

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#0F2357]">
      {/* Sticky Banking Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5ECF6]/80 bg-[#F4F7FC]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3.5 py-3 sm:px-6">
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
              <p className="truncate text-base font-bold tracking-tight text-[#0F2357] sm:text-lg">{pageTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/member/fund-transfer"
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

            <div className="hidden md:block">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white py-1 pl-2 pr-3 text-left shadow-xs transition-colors hover:bg-slate-50">
                    <span className="max-w-[9rem] truncate text-xs font-semibold text-[#0F2357]">
                      {member?.member_number ?? "Member"}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel className="truncate">{member?.full_name ?? "Member"}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/member/profile">My profile</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/member/settings">Settings</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={signingOut} onSelect={() => void handleSignOut()}>
                    {signingOut ? <Loader2 className="mr-2 size-4 animate-spin" /> : <LogOut className="mr-2 size-4" />}
                    {signingOut ? "Signing out…" : "Sign out"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content + Desktop Sidebar */}
      <div className="mx-auto flex max-w-6xl gap-6 px-3.5 pb-28 pt-4 sm:px-6 md:pb-12">
        <aside className="hidden w-60 shrink-0 md:block">
          <div className="sticky top-20 rounded-2xl border border-[#E5ECF6] bg-white p-3 shadow-[0_4px_20px_-6px_rgba(15,35,95,0.08)]">
            <div className="mb-3 flex items-center gap-2.5 border-b border-[#F1F5F9] px-2 pb-3">
              <img src="/Cslogo.webp" alt="Unity Credit" className="size-8 object-contain" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F2357]">Unity Credit</p>
                <p className="truncate text-[11px] text-[#64748B]">Member Banking</p>
              </div>
            </div>
            <nav className="space-y-1">
              {NAV.map((item) => (
                <NavItem key={item.to} item={item} active={pathname === item.to} />
              ))}
              <button
                onClick={handleSignOut}
                disabled={signingOut}
                className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
              >
                {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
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
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#E5ECF6] bg-white/95 px-1 pb-1.5 pt-1.5 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(15,35,95,0.08)] md:hidden">
        {BOTTOM_TABS.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors"
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full transition-all",
                  active
                    ? "bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] text-white shadow-xs"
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
                    ? "bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] text-white shadow-xs"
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
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
        active
          ? "bg-[#EEF3FF] font-semibold text-[#1D4ED8]"
          : "font-medium text-[#475569] hover:bg-slate-50 hover:text-[#0F2357]",
      )}
    >
      <item.icon className={cn("size-4", active ? "text-[#1D4ED8]" : "text-[#64748B]")} />
      {item.label}
    </Link>
  );
}
