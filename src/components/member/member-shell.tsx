import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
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
  Menu,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { AppLockOverlay } from "@/components/member/app-lock-overlay";
import { AppLockSetupDialog } from "@/components/member/app-lock-setup-dialog";
import { isAndroidNative, UnityAppLock, type AppLockStatus } from "@/lib/android-app-lock";
import { useMemberProfile, useMemberSignOut } from "@/hooks/use-member-portal";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/member/dashboard", label: "Dashboard", icon: LayoutDashboard, primary: true },
  { to: "/member/savings", label: "Savings", icon: WalletMinimal, primary: true },
  { to: "/member/fund-transfer", label: "Fund Transfer", icon: ArrowLeftRight, primary: true },
  { to: "/member/fd", label: "Fixed Deposit", icon: Wallet, primary: false },
  { to: "/member/rd", label: "RD Account", icon: Repeat, primary: true },
  { to: "/member/loan", label: "Loan", icon: Banknote, primary: true },
  { to: "/member/payment-history", label: "Payments", icon: ReceiptText, primary: true },
  { to: "/member/profile", label: "My Profile", icon: UserRound, primary: false },
  { to: "/member/settings", label: "Settings", icon: Settings, primary: false },
] as const;

export function MemberShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [appLockStatus, setAppLockStatus] = useState<AppLockStatus | null>(null);
  const [androidChecked, setAndroidChecked] = useState(() => !isAndroidNative());
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const queryClient = useQueryClient();
  const profile = useMemberProfile();
  const signOut = useMemberSignOut();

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
  const societyName = profile.data?.society?.name ?? "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";

  if (!androidChecked || (profile.isLoading && !profile.data)) {
    return <FullPageLoader message="Loading your Member Portal…" />;
  }

  if (isAndroidNative() && appLockStatus?.isLocked) {
    return (
      <AppLockOverlay
        status={appLockStatus}
        onUnlocked={(next) => {
          setAppLockStatus(next);
          void queryClient.invalidateQueries();
        }}
        onPasswordLogin={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-3 sm:px-4">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetTitle className="px-4 pt-4 text-base">{societyName}</SheetTitle>
              <nav className="mt-4 space-y-1 px-2 pb-6">
                {NAV.map((item) => (
                  <NavItem key={item.to} item={item} active={pathname === item.to} onClick={() => setMenuOpen(false)} />
                ))}
                <button
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="mt-2 flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground hover:bg-muted disabled:opacity-50"
                >
                  {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
                  {signingOut ? "Signing out…" : "Sign out"}
                </button>
              </nav>
            </SheetContent>
          </Sheet>

          <div className="grid size-15 shrink-0 place-items-center rounded-md  text-sm font-bold text-primary-foreground">
            <img
    src="/Cslogo.webp"
    alt="Logo"
    width={36}
    height={36}
    decoding="async"
    className="size-9 object-contain "
  />                                            
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight">{societyName}</p>
            <p className="truncate text-xs text-muted-foreground">Member portal</p>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-full border py-1 pl-1 pr-2 transition-colors hover:bg-muted">
                <MemberAvatar name={member?.full_name} photo={member?.photo_data_url} className="size-8" />
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[9rem] truncate text-sm font-medium leading-tight">
                    {member?.full_name ?? "Member"}
                  </span>
                  <span className="block text-xs text-muted-foreground">{member?.member_number ?? "—"}</span>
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
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-3 pb-24 pt-4 sm:px-4 md:pb-10">
        <aside className="hidden w-56 shrink-0 md:block">
          <nav className="sticky top-20 space-y-1">
            {NAV.map((item) => (
              <NavItem key={item.to} item={item} active={pathname === item.to} />
            ))}
            <button
              onClick={handleSignOut}
              disabled={signingOut}
              className="mt-2 flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0] ?? "").startsWith("member") })}>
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

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-background/95 backdrop-blur md:hidden">
        {NAV.filter((i) => i.primary).map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                "flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-5" />
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          );
        })}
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
        "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
        active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
      )}
    >
      <item.icon className="size-4" />
      {item.label}
    </Link>
  );
}
