import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  LayoutDashboard,
  Building2,
  Users,
  IdCard,
  PieChart,
  Wallet ,
  Banknote,
  BookOpenCheck,
  FileBarChart,
  ShieldCheck,
  Settings,
  Search,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Lock,
  UserCog,
  ArrowLeftRight,
  Loader2,
  Globe,
} from "lucide-react";
import { api, signOut } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { searchEverything } from "@/lib/members.functions";
import { StaffEmiBell } from "@/components/staff-emi-bell";
import { StaffEmiLoginPopup } from "@/components/staff-emi-login-popup";
import { Button } from "@/components/ui/button";
import { FullPageLoader } from "@/components/ui/loading";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type NavLeaf = { label: string; to?: string; permission?: [string, string]; superAdminOnly?: boolean; soon?: boolean };
type NavGroup = { label: string; icon: typeof Users; items: NavLeaf[] };

const NAV: NavGroup[] = [
  { label: "Dashboard", icon: LayoutDashboard, items: [{ label: "Overview", to: "/dashboard" }] },
  {
    label: "Society",
    icon: Building2,
    items: [
      { label: "Society Profile", to: "/society", permission: ["society", "view"] },
      { label: "Numbering & Settings", to: "/settings", permission: ["settings", "view"] },
      { label: "Verification Settings", to: "/settings/verification", superAdminOnly: true },
      { label: "EMI Rounding Settings", to: "/settings/emi-rounding", superAdminOnly: true },
      { label: "EMI Notification Settings", to: "/settings/emi-notifications", superAdminOnly: true },
      { label: "App Version Management", to: "/settings/app-version", superAdminOnly: true },
    ],
  },
  {
    label: "Members",
    icon: Users,
    items: [
      { label: "All Members", to: "/members", permission: ["members", "view"] },
      { label: "Register Member", to: "/members/new", permission: ["members", "create"] },
      { label: "Membership Fees", to: "/membership-fees", permission: ["membership_fee", "view"] },
      { label: "KYC", to: "/kyc", permission: ["kyc", "view"] },
      { label: "Application Forms", to: "/forms", permission: ["members", "view"] },
      { label: "Member Ledger", to: "/members", permission: ["reports", "view"] },
    ],
  },
  {
    label: "Share Capital",
    icon: PieChart,
    items: [
      { label: "Share Accounts & Ledger", to: "/shares", permission: ["share_capital", "view"] },
      { label: "Share Certificates", to: "/shares/certificates", permission: ["share_capital", "view"] },
    ],
  },
  {
    label: "Deposits",
    icon: Wallet,
    items: [
      { label: "Savings", to: "/savings", permission: ["savings", "view"] },
      { label: "Daily / FD / RD", to: "/deposits", permission: ["deposits", "view"] },
      { label: "Collection Register", to: "/collections", permission: ["collections", "view"] },
      { label: "Daily Reconciliation", to: "/collections/reconciliation", permission: ["collections", "view"] },
    ],
  },
  {
    label: "Loans",
    icon: Banknote,
    items: [
      { label: "Applications", to: "/loans", permission: ["loans", "view"] },
      { label: "New Application", to: "/loans/new", permission: ["loans", "create"] },
      { label: "EMI Calculator", to: "/loans/emi-calculator", permission: ["loans", "view"] },
      { label: "Collect Loan", to: "/loans/collect", permission: ["loans", "create"] },
      { label: "EMI Reminders & Overdues", to: "/loans/emi-reminders", permission: ["loans", "view"] },
      { label: "Loan Products", to: "/loans/products", permission: ["loans", "view"] },
      { label: "Collections", to: "/collections", permission: ["collections", "view"] },
      { label: "Day Reconciliation", to: "/collections/reconciliation", permission: ["collections", "view"] },
      { label: "Overdue & Defaulters", to: "/loans/overdue", permission: ["loans", "view"] },
    ],
  },
  {
    label: "Accounting",
    icon: BookOpenCheck,
    items: [
      { label: "Chart of Accounts", to: "/accounting", permission: ["accounting", "view"] },
      { label: "Expenses", to: "/expenses", permission: ["expenses", "view"] },
      { label: "Day Book / Journal", to: "/accounting/journal", permission: ["accounting", "view"] },
      { label: "Wallet", to: "/accounting/wallet", permission: ["accounting", "view"] },
      { label: "Corrections Register", to: "/accounting/corrections", superAdminOnly: true },
    ],
  },
  {
    label: "Fund Transfer Management",
    icon: ArrowLeftRight,
    items: [
      { label: "Transfers & Controls", to: "/fund-transfers", permission: ["fund_transfer", "view"] },
    ],
  },

  {
    label: "Reports",
    icon: FileBarChart,
    items: [
      { label: "CA & Auditor Portal", to: "/ca-audit", permission: ["ca_audit", "view"] },
      { label: "Member Reports", to: "/members", permission: ["reports", "view"] },
      { label: "Deposit Reports", to: "/reports/deposits", permission: ["reports", "view"] },
      { label: "Loan Reports", to: "/reports/loans", permission: ["reports", "view"] },
      { label: "Round-Off Report", to: "/reports/round-off", permission: ["reports", "view"] },
      { label: "Audit Reports", to: "/audit", permission: ["audit", "view"] },
      { label: "Date Modification Log", to: "/reports/date-edits", superAdminOnly: true },
    ],
  },
  {
    label: "Administration",
    icon: ShieldCheck,
    items: [
      { label: "Unity Credit Score", to: "/ucs", superAdminOnly: true },
      { label: "Correction Centre", to: "/correction-centre", superAdminOnly: true },
      { label: "Users", to: "/users", permission: ["users", "view"] },
      { label: "Roles & Permissions", to: "/roles", permission: ["roles", "view"] },
      { label: "Audit Logs", to: "/audit", permission: ["audit", "view"] },
      {
        label: "Backup",
        to: "/backup",
        permission: ["backup", "view"],
      },
      { label: "Push Notifications", to: "/notifications", superAdminOnly: true },
    ],
  },
  {
    label: "Website Management",
    icon: Globe,
    items: [
      { label: "Photo Gallery", to: "/settings/gallery", superAdminOnly: true },
      { label: "Advertisements", to: "/advertisements", superAdminOnly: true },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { session, can, roles, isLoading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      await signOut();
      navigate({ to: "/auth", replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  if (sessionLoading && !session) {
    return <FullPageLoader message="Verifying your Unity Credit session…" />;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-sidebar text-sidebar-foreground transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-3">
          <div className="grid size-8 place-items-center rounded-md text-sm font-bold text-sidebar-primary-foreground">
            <div className="flex size-8 items-center justify-center rounded-md overflow-hidden">
  <img
    src="/Cslogo.webp"
    alt="Logo"
    width={24}
    height={24}
    decoding="async"
    className="size-6 object-contain"
  />
</div>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.</p>
            <p className="truncate text-[11px] text-sidebar-foreground/60">Management System</p>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
          {NAV.map((group) => {
            const visible = group.items.filter((item) => {
              if (item.superAdminOnly && !roles.includes("super_admin")) return false;
              return item.soon || !item.permission || can(item.permission[0], item.permission[1]);
            });
            if (visible.length === 0) return null;
            const Icon = group.icon;
            return (
              <div key={group.label}>
                <p className="flex items-center gap-1.5 px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                  <Icon className="size-3.5" />
                  {group.label}
                </p>
                <ul className="space-y-0.5">
                  {visible.map((item) => (
                    <li key={item.label}>
                      {item.soon || !item.to ? (
                        <span className="flex cursor-not-allowed items-center justify-between rounded-md px-2.5 py-1 text-[13px] text-sidebar-foreground/35">
                          {item.label}
                          <Lock className="size-3" />
                        </span>
                      ) : (
                        <Link
                          to={item.to}
                          onClick={() => setOpen(false)}
                          className={cn(
                            "flex items-center justify-between rounded-md px-2.5 py-1 text-[13px] transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                            pathname === item.to && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                          )}
                        >
                          {item.label}
                          <ChevronRight className="size-3.5 opacity-40" />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-sidebar-border p-2.5">
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground">
              {initials(session?.profile?.full_name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{session?.profile?.full_name ?? "Staff"}</p>
              <p className="truncate text-xs text-sidebar-foreground/60">
                {session?.roles?.[0]?.replace(/_/g, " ") ?? "No role assigned"}
              </p>
            </div>
            <button
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              className="text-sidebar-foreground/70 hover:text-sidebar-foreground disabled:opacity-50"
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
            </button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-40 bg-foreground/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b bg-card px-4 py-3">
          <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </button>
          {can("members", "view") && <GlobalSearch />}
          <div className="ml-auto flex items-center gap-2">
            <StaffEmiBell />
            <Badge variant="outline" className="hidden sm:inline-flex">
              Live
            </Badge>

            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              loading={signingOut}
              loadingText="Signing out…"
              className="hidden sm:inline-flex"
            >
              Sign out
            </Button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <StaffEmiLoginPopup />
  {sessionLoading && !session ? <FullPageLoader message="Loading your workspace…" /> : children}

  <footer className="mt-10 border-t pt-6 pb-2 text-center text-xs text-muted-foreground">
    <p>
      <span className="font-medium">© 2026 unitycredit.in.</span>{" "}
      All Rights Reserved.
    </p>

    <p className="mt-1">
      Designed &amp; Developed by{" "}
      <span className="font-semibold text-foreground">
        DigitalCrowdTech
      </span>
    </p>
  </footer>
</main>
      </div>
    </div>
  );
}

function GlobalSearch() {
  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Array<{ id: string; member_number: string; full_name: string }>>([]);
  const search = useServerFn(searchEverything);
  const navigate = useNavigate();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestQueryRef = useRef("");

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function run(value: string) {
    setTerm(value);
    latestQueryRef.current = value;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (value.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res =
          typeof window !== "undefined"
            ? await api.post<{ members: Array<{ id: string; member_number: string; full_name: string }> }>(
                "/members/search",
                { term: value },
              )
            : await search({ data: { term: value } });
        if (latestQueryRef.current === value) {
          setResults(res.members);
        }
      } catch {
        toast.error("Search is not available for your role");
      } finally {
        if (latestQueryRef.current === value) {
          setSearching(false);
        }
      }
    }, 250);
  }

  return (
    <div className="relative w-full max-w-md">
      {searching ? (
        <Loader2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      )}
      <Input
        value={term}
        onChange={(e) => run(e.target.value)}
        placeholder="Search member number, name or mobile…"
        className="pl-9"
      />
      {results.length > 0 && (
        <ul className="absolute z-40 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-lg">
          {results.map((m) => (
            <li key={m.id}>
              <button
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-accent/10"
                onClick={() => {
                  setResults([]);
                  setTerm("");
                  navigate({ to: "/members/$id", params: { id: m.id } });
                }}
              >
                <span>{m.full_name}</span>
                <span className="tabular text-xs text-muted-foreground">{m.member_number}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PermissionGate({
  module,
  action,
  children,
  fallback,
}: {
  module: string;
  action: string;
  children: React.ReactNode;
  /** Pass null to hide the control silently instead of showing the notice. */
  fallback?: React.ReactNode;
}) {
  const { can, isLoading } = useSession();
  if (isLoading) return null;
  if (!can(module, action)) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <div className="grid place-items-center rounded-lg border border-dashed p-12 text-center">
        <UserCog className="mb-3 size-8 text-muted-foreground" />
        <p className="font-medium">You don't have access to this module</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Ask a Society Admin to grant the <code>{module}:{action}</code> permission to your role.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
