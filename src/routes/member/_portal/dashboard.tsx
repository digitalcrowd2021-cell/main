import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  WalletMinimal,
  Repeat,
  Banknote,
  Wallet,
  QrCode,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  ReceiptText,
  IdCard,
  AlertCircle,
  ExternalLink,
  X,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { resolveApiAssetUrl } from "@/lib/api";
import {
  formatAdCurrency,
  formatAdEmiText,
  memberAdvertisementsApi,
  validateAdRedirectUrl,
  type AdEmiFrequency,
  type MemberAdItem,
} from "@/lib/advertisements.functions";
import {
  useMemberDeposits,
  useMemberLoans,
  useMemberProfile,
  useMemberSavings,
} from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/dashboard")({
  validateSearch: (search: Record<string, unknown>): { ad?: string } => ({
    ...(typeof search["ad"] === "string" && search["ad"] ? { ad: search["ad"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "My Dashboard | Member Portal" },
      { name: "description", content: "Your savings balance, fixed and recurring deposit amounts, and pending loan summary." },
      { property: "og:title", content: "My Dashboard | Member Portal" },
      { property: "og:description", content: "Savings, FD, RD and loan summary at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberDashboard,
});

const CREDIT_TYPES = new Set(["deposit", "interest", "transfer_in", "reversal_credit"]);

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberDashboard() {
  const { ad: deepLinkAdId } = Route.useSearch();
  const navigate = useNavigate();
  const [hideBalance, setHideBalance] = useState(false);
  const [selectedAd, setSelectedAd] = useState<MemberAdItem | null>(null);
  const savedScrollRef = useRef<{ windowY: number; mainTop: number } | null>(null);

  const openAdViewer = (ad: MemberAdItem) => {
    const mainEl = document.querySelector("main");
    savedScrollRef.current = {
      windowY: window.scrollY,
      mainTop: mainEl ? mainEl.scrollTop : 0,
    };
    setSelectedAd(ad);
  };

  const closeAdViewer = () => {
    setSelectedAd(null);
    if (deepLinkAdId) {
      void navigate({ to: "/member/dashboard", search: {} as never, replace: true });
    }
    const saved = savedScrollRef.current;
    savedScrollRef.current = null;
    if (saved) {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: saved.windowY, behavior: "instant" as ScrollBehavior });
        const mainEl = document.querySelector("main");
        if (mainEl) mainEl.scrollTop = saved.mainTop;
      });
    }
  };

  const openAdRedirect = (redirectUrl: string | null | undefined): boolean => {
    const check = validateAdRedirectUrl(redirectUrl);
    if (!check.valid || !check.normalized) return false;
    if (check.isInternal) {
      void navigate({ to: check.normalized as never });
    } else {
      window.open(check.normalized, "_blank", "noopener,noreferrer");
    }
    return true;
  };

  const handleBannerClick = (ad: MemberAdItem) => {
    if (openAdRedirect(ad.redirect_url)) return;
    openAdViewer(ad);
  };
  const profile = useMemberProfile();
  const savings = useMemberSavings();
  const deposits = useMemberDeposits();
  const loans = useMemberLoans();

  // Load advertisements independently so dashboard balances never block on ads
  const adsQuery = useQuery({
    queryKey: ["member-advertisements"],
    queryFn: memberAdvertisementsApi.list,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  const deepLinkAdQuery = useQuery({
    queryKey: ["member-advertisement-detail", deepLinkAdId],
    queryFn: () => memberAdvertisementsApi.get(deepLinkAdId!),
    enabled: Boolean(deepLinkAdId),
    staleTime: 30_000,
  });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void adsQuery.refetch();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [adsQuery]);

  const topBanners = adsQuery.data?.top_banner ?? [];
  const featuredOffers = adsQuery.data?.featured_offers ?? [];

  const member = profile.data?.member;
  const savingsAccounts = savings.data?.accounts ?? [];
  const primarySavings = savingsAccounts.find((a: any) => a.status === "active") ?? savingsAccounts[0];
  const savingsBalance = savingsAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);

  const fdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "fixed");
  const fdBalance = fdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const primaryFd = fdAccounts[0];

  const rdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "recurring" || a.deposit_type === "daily");
  const rdBalance = rdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const primaryRd = rdAccounts.length === 1 && rdAccounts[0].deposit_type === "recurring" ? rdAccounts[0] : null;

  const loan = (loans.data?.loans ?? [])[0];
  const pendingLoanAmount = loan ? Number(loan.pending_loan_balance ?? 0) : 0;

  const activeAccountCount =
    savingsAccounts.filter((a: any) => a.status === "active").length +
    fdAccounts.filter((a: any) => a.status === "active").length +
    rdAccounts.filter((a: any) => a.status === "active").length +
    (loans.data?.loans ?? []).length;

  if (profile.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid grid-cols-4 gap-2.5">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  const anyError = profile.isError || savings.isError || deposits.isError || loans.isError;
  const anyFetching = profile.isFetching || savings.isFetching || deposits.isFetching || loans.isFetching;

  function retryFailed() {
    if (profile.isError) void profile.refetch();
    if (savings.isError) void savings.refetch();
    if (deposits.isError) void deposits.refetch();
    if (loans.isError) void loans.refetch();
  }

  const maskedAcc = primarySavings?.account_number
    ? `•••• ${String(primarySavings.account_number).slice(-4)}`
    : "No account";

  return (
    <div className="space-y-5">
      {anyError && (
        <QueryErrorBanner
          title="Some account balances could not be loaded"
          message="Balances shown as Unavailable could not be retrieved from the server."
          onRetry={retryFailed}
          isRetrying={anyFetching}
        />
      )}

      {Boolean(member?.must_change_password) && (
        <div className="rounded-lg border border-[#FDE047] bg-[#FEF9C3] p-3 text-xs text-[#713F12] sm:text-sm">
          Please change the temporary password issued by the society office.{" "}
          <Link to="/member/settings" className="font-semibold underline underline-offset-2">
            Change now
          </Link>
        </div>
      )}

      {/* Placement 1 — Top Banner Advertisements (hidden when empty) */}
      <MemberAdCarousel ads={topBanners} onSelectAd={handleBannerClick} />

      {/* Top Row: Savings Hero Card + Quick Actions */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        <FadeIn className="lg:col-span-7">
          <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#4338CA] p-5 text-white shadow-[0_12px_30px_-10px_rgba(29,78,216,0.45)] lg:p-7">
            <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur-xs lg:size-11">
                  <Landmark className="size-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-medium text-blue-100 lg:text-[15px] lg:font-semibold lg:text-white">
                    Savings Account
                  </p>
                  <p className="font-mono text-sm font-semibold tracking-wide text-[#B5C4FF] tabular-nums">
                    {maskedAcc}
                  </p>
                </div>
              </div>
              {primarySavings && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#1D4ED8] shadow-xs lg:text-[12px]">
                  <span className="size-1.5 rounded-full bg-[#1D4ED8]" />
                  <span className="capitalize">{primarySavings.status}</span>
                </span>
              )}
            </div>

            <div className="mt-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#B5C4FF]">Available Balance</p>
                <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {savings.isLoading
                    ? "—"
                    : savings.isError
                      ? "Unavailable"
                      : hideBalance
                        ? "₹ ••••••"
                        : formatCurrency(savingsBalance)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHideBalance((v) => !v)}
                aria-label={hideBalance ? "Show balance" : "Hide balance"}
                className="grid size-9 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 lg:size-11"
              >
                {hideBalance ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs text-[#B5C4FF] lg:text-[14px]">
              <span>Member ID: {member?.member_number ?? "—"}</span>
              <div className="flex items-center gap-3">
                {primarySavings?.interest_rate ? (
                  <span className="font-semibold text-white tabular-nums">{primarySavings.interest_rate}% p.a.</span>
                ) : null}
                <Link
                  to="/member/id-card"
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1D4ED8] shadow-xs transition-colors hover:bg-blue-50"
                >
                  <IdCard className="size-3.5" /> My ID Card
                </Link>
              </div>
            </div>
          </div>
        </FadeIn>

        {/* Quick Actions (2x2 Bento Grid with Subtitles) */}
        <section className="flex flex-col justify-between gap-3 lg:col-span-5 lg:rounded-xl lg:border lg:border-[#C4C5D7] lg:bg-white lg:p-6 lg:shadow-xs">
          <h2 className="text-base font-semibold text-[#0B1C30] lg:text-[18px]">
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:flex-1 lg:gap-3.5">
            <QuickAction
              to="/member/fund-transfer"
              search={{ tab: "scan-pay" }}
              icon={QrCode}
              label="Scan & Pay"
              subtitle="Instant QR"
              tone="bg-[#1D4ED8] text-white"
            />
            <QuickAction
              to="/member/savings"
              icon={WalletMinimal}
              label="Savings"
              subtitle="Deposit"
              tone="bg-[#EFEFFF] text-[#1D4ED8]"
            />
            <QuickAction
              to="/member/payment-history"
              icon={ReceiptText}
              label="Payments"
              subtitle="Transfer"
              tone="bg-[#FEF9C3] text-[#713F12]"
            />
            <QuickAction
              to="/member/fd"
              icon={Wallet}
              label="Fixed Deposit"
              subtitle={`${primaryFd?.interest_rate ?? 7.5}% p.a.`}
              tone="bg-[#DCE1FF] text-[#001551]"
            />
          </div>
        </section>
      </section>

      {/* Placement 2 — Featured Offers Advertisements (hidden when empty) */}
      <MemberAdCarousel
        title="Featured Offers"
        ads={featuredOffers}
        onSelectAd={handleBannerClick}
      />

      {/* Your Accounts */}
      <section className="space-y-2.5 lg:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357] lg:text-[18px] lg:font-semibold lg:text-[#191B23]">
            Your Accounts
          </h2>
          <span className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655] tabular-nums">
            {activeAccountCount} active {activeAccountCount === 1 ? "account" : "accounts"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-6 lg:items-stretch">
          <Link to="/member/fd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full flex-col justify-between gap-4 p-4 lg:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#EDEDF9] text-[#3C28B8] lg:size-10">
                    <Wallet className="size-4.5" />
                  </span>
                  {primaryFd?.interest_rate ? (
                    <span className="rounded-full bg-[#EDEDF9] px-2.5 py-1 text-[11px] font-semibold text-[#3C28B8] lg:text-[12px] tabular-nums">
                      {primaryFd.interest_rate}%
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655]">Fixed Deposit</p>
                  <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg lg:text-[22px] lg:text-[#191B23]">
                    {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(fdBalance)}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#64748B] lg:text-[12px] lg:text-[#434655]">
                    {primaryFd?.maturity_date ? `Matures ${formatDate(primaryFd.maturity_date)}` : `${fdAccounts.length} account(s)`}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/member/rd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full flex-col justify-between gap-4 p-4 lg:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#D1FAE5] text-[#065F46] lg:size-10">
                    <Repeat className="size-4.5" />
                  </span>
                  {primaryRd?.installments_total ? (
                    <span className="rounded-full bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px] tabular-nums">
                      {primaryRd.installments_paid ?? 0}/{primaryRd.installments_total} Paid
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655]">Recurring &amp; daily deposits</p>
                  <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg lg:text-[22px] lg:text-[#191B23]">
                    {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(rdBalance)}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#64748B] lg:text-[12px] lg:text-[#434655]">
                    {primaryRd?.installment_amount
                      ? `${formatCurrency(primaryRd.installment_amount)} / ${primaryRd.installment_frequency === "daily" ? "day" : primaryRd.installment_frequency === "weekly" ? "week" : "month"}`
                      : `${rdAccounts.length} account(s)`}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/member/loan" className="col-span-2 block lg:col-span-1">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full items-center justify-between gap-3 p-4 lg:flex-col lg:items-stretch lg:justify-between lg:gap-4 lg:p-6">
                <div className="flex min-w-0 items-center gap-3 lg:items-center lg:justify-between">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#DCE1FF] text-[#0039A8]">
                    <Banknote className="size-5" />
                  </span>
                  {loan?.next_payment_date && (
                    <span className="hidden rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[12px] font-semibold text-[#78350F] lg:inline-flex">
                      EMI Due {formatDate(loan.next_payment_date)}
                    </span>
                  )}
                  <div className="min-w-0 lg:hidden">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#0F2357]">Loan Account</p>
                      {loan?.next_payment_date && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          EMI Due {formatDate(loan.next_payment_date)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#64748B]">
                      {loans.isLoading
                        ? "Loading…"
                        : loans.isError
                          ? "Unavailable"
                          : loan
                            ? `Outstanding ${formatCurrency(pendingLoanAmount)}${loan.interest_rate ? ` · ${loan.interest_rate}% p.a.` : ""}`
                            : "No active loan"}
                    </p>
                  </div>
                </div>
                <ChevronRight className="size-4 shrink-0 text-[#64748B] lg:hidden" />
                <div className="hidden lg:block">
                  <p className="text-[14px] font-medium text-[#434655]">Loan Account</p>
                  <p className="mt-0.5 text-[22px] font-bold text-[#191B23] tabular-nums">
                    {loans.isLoading ? "—" : loans.isError ? "Unavailable" : formatCurrency(pendingLoanAmount)}
                  </p>
                  <p className="mt-1 truncate text-[12px] text-[#434655]">
                    {loan
                      ? `${loan.interest_rate ? `${loan.interest_rate}% p.a.` : "Active loan"}`
                      : "No active loan"}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      </section>

      {/* Recent Activity */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357]">Recent Activity</h2>
          <Link to="/member/savings" className="text-xs font-semibold text-[#1D4ED8] hover:underline">
            View All
          </Link>
        </div>

        <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
          <CardContent className="divide-y divide-[#F1F5F9] p-0">
            {(savings.data?.transactions ?? []).slice(0, 5).map((t: any) => {
              const isCredit = CREDIT_TYPES.has(t.txn_type);
              const label =
                t.narration ||
                (t.txn_type === "transfer_out"
                  ? "Fund Transfer · Debit"
                  : t.txn_type === "transfer_in"
                    ? "Fund Transfer · Credit"
                    : t.receipt_number || t.txn_type);
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-full ${
                        isCredit ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"
                      }`}
                    >
                      {isCredit ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F2357]">{label}</p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {formatDate(t.txn_date)} · {t.receipt_number || t.txn_type}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        t.is_reversed
                          ? "text-[#64748B] line-through"
                          : isCredit
                            ? "text-emerald-600"
                            : "text-rose-600"
                      }`}
                    >
                      {isCredit ? "+" : "-"}
                      {formatCurrency(t.amount)}
                    </p>
                  </div>
                </div>
              );
            })}
            {!savings.isLoading && (savings.data?.transactions ?? []).length === 0 && (
              <p className="p-6 text-center text-sm text-[#64748B]">No recent transactions yet.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Full-Screen Advertisement Viewer (tap or push deep-link) */}
      <FullScreenAdViewer
        open={Boolean(selectedAd || deepLinkAdId)}
        selectedAd={selectedAd}
        deepLinkAdId={deepLinkAdId}
        deepLinkLoading={deepLinkAdQuery.isLoading}
        deepLinkAd={deepLinkAdQuery.data}
        onOpenRedirect={(url) => {
          if (openAdRedirect(url)) {
            closeAdViewer();
          }
        }}
        onClose={closeAdViewer}
      />
    </div>
  );
}

function FullScreenAdViewer({
  open,
  selectedAd,
  deepLinkAdId,
  deepLinkLoading,
  deepLinkAd,
  onOpenRedirect,
  onClose,
}: {
  open: boolean;
  selectedAd: MemberAdItem | null;
  deepLinkAdId: string | undefined;
  deepLinkLoading: boolean;
  deepLinkAd:
    | {
        active: boolean;
        id?: string;
        title?: string;
        description?: string | null;
        redirect_url?: string | null;
        offer_label?: string | null;
        price_amount?: number | null;
        emi_amount?: number | null;
        emi_frequency?: AdEmiFrequency | null;
        image_url?: string;
        message?: string;
      }
    | undefined;
  onOpenRedirect: (url: string) => void;
  onClose: () => void;
}) {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const isPinchingRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const touchStartPosRef = useRef({ x: 0, y: 0 });
  const hasMovedRef = useRef(false);
  const lastTapRef = useRef(0);

  const activeAd = selectedAd
    ? {
        title: selectedAd.title,
        description: selectedAd.description,
        redirect_url: selectedAd.redirect_url,
        offer_label: selectedAd.offer_label,
        price_amount: selectedAd.price_amount,
        emi_amount: selectedAd.emi_amount,
        emi_frequency: selectedAd.emi_frequency,
        image_url: selectedAd.image_url,
      }
    : deepLinkAd?.active && deepLinkAd.image_url
      ? {
          title: deepLinkAd.title || "Advertisement",
          description: deepLinkAd.description ?? null,
          redirect_url: deepLinkAd.redirect_url ?? null,
          offer_label: deepLinkAd.offer_label ?? null,
          price_amount: deepLinkAd.price_amount ?? null,
          emi_amount: deepLinkAd.emi_amount ?? null,
          emi_frequency: deepLinkAd.emi_frequency ?? null,
          image_url: deepLinkAd.image_url,
        }
      : null;

  useEffect(() => {
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  }, [open, activeAd?.image_url]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const clampTranslate = (x: number, y: number, currentScale: number) => {
    const maxX = Math.max(0, (currentScale - 1) * 180);
    const maxY = Math.max(0, (currentScale - 1) * 260);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const toggleDoubleZoom = () => {
    if (scale > 1.05) {
      setScale(1);
      setTranslate({ x: 0, y: 0 });
    } else {
      setScale(2.5);
      setTranslate({ x: 0, y: 0 });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t0 = e.touches[0];
    const t1 = e.touches[1];
    if (e.touches.length === 2 && t0 && t1) {
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartScaleRef.current = scale;
      isPinchingRef.current = true;
      hasMovedRef.current = true;
    } else if (e.touches.length === 1 && t0) {
      isPinchingRef.current = false;
      hasMovedRef.current = false;
      touchStartPosRef.current = { x: t0.clientX, y: t0.clientY };
      panStartRef.current = {
        x: t0.clientX - translate.x,
        y: t0.clientY - translate.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t0 = e.touches[0];
    const t1 = e.touches[1];
    if (e.touches.length === 2 && pinchStartDistRef.current && t0 && t1) {
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);
      const nextScale = Math.min(4, Math.max(1, pinchStartScaleRef.current * (dist / pinchStartDistRef.current)));
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setTranslate({ x: 0, y: 0 });
      }
      hasMovedRef.current = true;
    } else if (e.touches.length === 1 && !isPinchingRef.current && t0) {
      const dx = t0.clientX - touchStartPosRef.current.x;
      const dy = t0.clientY - touchStartPosRef.current.y;
      if (Math.hypot(dx, dy) > 6) {
        hasMovedRef.current = true;
      }
      if (scale > 1.05) {
        setTranslate(
          clampTranslate(
            t0.clientX - panStartRef.current.x,
            t0.clientY - panStartRef.current.y,
            scale,
          ),
        );
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
      isPinchingRef.current = false;
      if (scale <= 1.05) {
        setScale(1);
        setTranslate({ x: 0, y: 0 });
      }
    }
    if (e.touches.length === 0 && !hasMovedRef.current) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        toggleDoubleZoom();
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-state="open"
      aria-label={activeAd?.title || "Advertisement Viewer"}
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white overscroll-none touch-none"
    >
      {/* Top-right Close Button */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-end p-3 sm:p-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close advertisement"
          className="pointer-events-auto grid size-10 place-items-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur-xs transition-colors hover:bg-black/80"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* Main Content */}
      {activeAd ? (
        <>
          <div
            className="flex flex-1 items-center justify-center overflow-hidden p-3 sm:p-6"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onDoubleClick={toggleDoubleZoom}
          >
            <img
              src={resolveApiAssetUrl(activeAd.image_url)}
              alt={activeAd.title}
              draggable={false}
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
              className="max-h-full max-w-full select-none object-contain transition-transform duration-100 ease-out will-change-transform"
              style={{
                transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
              }}
            />
          </div>

          <div className="pointer-events-none z-10 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-4 pt-6 pb-5 sm:px-6">
            <div className="mx-auto max-w-2xl space-y-1.5">
              {activeAd.offer_label && (
                <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-blue-200">
                  {activeAd.offer_label}
                </span>
              )}
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white sm:text-lg">{activeAd.title}</h2>
                <span className="shrink-0 text-[11px] text-white/70">
                  {scale > 1.05 ? "Double-tap to reset" : "Pinch or double-tap to zoom"}
                </span>
              </div>
              {activeAd.description && (
                <p className="text-xs leading-relaxed text-white/85 sm:text-sm">{activeAd.description}</p>
              )}
              {(formatAdCurrency(activeAd.price_amount) || formatAdEmiText(activeAd.emi_amount, activeAd.emi_frequency)) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs sm:text-sm">
                  {formatAdCurrency(activeAd.price_amount) && (
                    <span className="font-semibold text-white tabular-nums">
                      Price: {formatAdCurrency(activeAd.price_amount)}
                    </span>
                  )}
                  {formatAdEmiText(activeAd.emi_amount, activeAd.emi_frequency) && (
                    <span className="font-semibold text-blue-200 tabular-nums">
                      EMI: {formatAdEmiText(activeAd.emi_amount, activeAd.emi_frequency)}
                    </span>
                  )}
                </div>
              )}
              {activeAd.redirect_url && validateAdRedirectUrl(activeAd.redirect_url).valid && (
                <div className="pointer-events-auto pt-1">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenRedirect(activeAd.redirect_url!)}
                    className="gap-1.5 bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                  >
                    <ExternalLink className="size-3.5" />
                    Open Link
                  </Button>
                </div>
              )}
            </div>
          </div>
        </>
      ) : deepLinkAdId && deepLinkLoading ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white/10 p-5">
            <Skeleton className="h-6 w-48 bg-white/20" />
            <Skeleton className="h-44 w-full rounded-xl bg-white/20" />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-[#0B1C30] shadow-xl">
            <div className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="size-5 text-amber-600" />
              <h2 className="text-base font-semibold">Advertisement Unavailable</h2>
            </div>
            <p className="text-sm text-[#64748B]">
              {deepLinkAd?.message || "This advertisement has expired or is no longer active."}
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={onClose}>
                Return to Dashboard
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MemberAdCarousel({
  title,
  ads,
  onSelectAd,
}: {
  title?: string;
  ads: MemberAdItem[];
  onSelectAd: (ad: MemberAdItem) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (currentSlide >= ads.length) setCurrentSlide(0);
  }, [ads.length, currentSlide]);

  const goToSlide = (index: number) => {
    if (ads.length === 0) return;
    const next = (index + ads.length) % ads.length;
    setCurrentSlide(next);
    const track = trackRef.current;
    if (track) {
      track.scrollTo({ left: track.clientWidth * next, behavior: "smooth" });
    }
  };

  useEffect(() => {
    if (paused || ads.length <= 1) return;
    const id = window.setInterval(() => {
      setCurrentSlide((prev) => {
        const next = (prev + 1) % ads.length;
        const track = trackRef.current;
        if (track) {
          track.scrollTo({ left: track.clientWidth * next, behavior: "smooth" });
        }
        return next;
      });
    }, 5000);
    return () => window.clearInterval(id);
  }, [paused, ads.length]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || ads.length <= 1) return;
    let timer: number | undefined;
    const onScroll = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (track.clientWidth > 0) {
          const idx = Math.round(track.scrollLeft / track.clientWidth);
          if (idx >= 0 && idx < ads.length) {
            setCurrentSlide(idx);
          }
        }
      }, 80);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (timer) window.clearTimeout(timer);
      track.removeEventListener("scroll", onScroll);
    };
  }, [ads.length]);

  if (ads.length === 0) return null;

  return (
    <section aria-label={title || "Promotional Banner"} className="space-y-2.5">
      {title && (
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0B1C30] lg:text-[18px]">{title}</h2>
        </div>
      )}

      <div
        className="relative w-full overflow-hidden rounded-[16px]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={(e) => {
          setPaused(true);
          didSwipeRef.current = false;
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchMove={(e) => {
          const startX = touchStartXRef.current;
          const curX = e.touches[0]?.clientX;
          if (startX !== null && curX !== undefined && Math.abs(curX - startX) > 10) {
            didSwipeRef.current = true;
          }
        }}
        onTouchEnd={() => {
          setPaused(false);
          touchStartXRef.current = null;
        }}
      >
        <div
          ref={trackRef}
          className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="region"
          aria-roledescription="carousel"
          aria-label={title || "Promotional offers"}
        >
          {ads.map((ad) => (
            <button
              key={ad.id}
              type="button"
              onClick={() => {
                if (didSwipeRef.current) {
                  didSwipeRef.current = false;
                  return;
                }
                onSelectAd(ad);
              }}
              aria-label={ad.title}
              className="aspect-[5/2] w-full shrink-0 snap-center overflow-hidden bg-slate-100 focus:outline-none"
            >
              <img
                src={resolveApiAssetUrl(ad.image_url)}
                alt={ad.title}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-full w-full object-contain"
              />
            </button>
          ))}
        </div>

        {ads.length > 1 && (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Advertisement slides"
          >
            {ads.map((ad, idx) => {
              const active = idx === currentSlide;
              return (
                <button
                  key={ad.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${idx + 1}: ${ad.title}`}
                  onClick={() => goToSlide(idx)}
                  className={`pointer-events-auto h-1.5 rounded-full shadow-xs transition-all duration-150 ${
                    active ? "w-5 bg-white" : "w-1.5 bg-white/60"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function QuickAction({
  to,
  search,
  icon: Icon,
  label,
  subtitle,
  tone,
}: {
  to: string;
  search?: Record<string, string>;
  icon: typeof WalletMinimal;
  label: string;
  subtitle?: string;
  tone: string;
}) {
  return (
    <Link
      to={to as never}
      search={search as never}
      className="flex items-center gap-3 rounded-xl border border-[#C4C5D7] bg-white p-3 transition-colors hover:bg-[#EFF4FF] lg:p-3.5"
    >
      <span className={`grid size-11 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex flex-col">
        <span className="truncate text-sm font-semibold leading-tight text-[#0B1C30]">
          {label}
        </span>
        {subtitle && (
          <span className="truncate text-xs text-[#434655] tabular-nums">
            {subtitle}
          </span>
        )}
      </div>
    </Link>
  );
}
