import { useEffect, useState, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LockKeyhole,
  LogIn,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Autoplay from "embla-carousel-autoplay";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { consumeSessionExpiredNotice } from "@/lib/api";
import { isMemberSignedIn, memberLogin } from "@/lib/member-api";

export const Route = createFileRoute("/member/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    expired: typeof search["expired"] === "string" ? search["expired"] : undefined,
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Member Login — Unity Mutually Aided Thrift & Credit" },
      {
        name: "description",
        content:
          "Members sign in with their registered mobile number and password to view savings, recurring deposits and loan repayment details.",
      },
      { property: "og:title", content: "Member Login | Co-operative Society Portal" },
      { property: "og:description", content: "Mobile number and password sign-in for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/member/login" }],
  }),
  component: MemberLogin,
});

const MEMBER_ADS = [
  {
    id: "ad-safe-1",
    title: "100% Safe & Secure Cooperative Society",
    subtitle: "Member deposits safeguarded with transparent governance",
    image: "/ads/unity-banner-safe-1.webp",
    alt: "100% Safe & Secure Cooperative Society",
    badge: "100% Safe & Secure",
  },
  {
    id: "ad-safe-2",
    title: "Every Saving Builds Your Future Building Wealth Through Unity",
    subtitle: "Flexible recurring & fixed deposit plans with steady returns",
    image: "/ads/unity-banner-safe-2.webp",
    alt: "Maximum Safety and High Returns on Deposits",
    badge: "Trusted Savings",
  },
  {
    id: "ad-safe-3",
    title: "Trusted Member Loans with Fast Disbursal",
    subtitle: "Low-interest credit support for member needs & businesses",
    image: "/ads/unity-banner-safe-3.webp",
    alt: "Trusted Loans and Fast Disbursal",
    badge: "Zero Hidden Charges",
  },
  {
    id: "ad-safe-4",
    title: "24/7 Secure & Encrypted Member Portal",
    subtitle: "Check passbook, loans, and transfers anytime safely",
    image: "/ads/unity-banner-safe-4.webp",
    alt: "24/7 Secure Member Portal and Passbook",
    badge: "Encrypted & Protected",
  },
];

function safeMemberPath(value: string | undefined) {
  if (!value || !value.startsWith("/member/") || value.startsWith("//") || value.startsWith("/member/login")) {
    return "/member/dashboard";
  }
  return value;
}

function MemberLogin() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const target = safeMemberPath(search.redirect);
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [desktopCarouselApi, setDesktopCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);

  const autoplayPlugin = useRef(
    Autoplay({ delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true })
  );
  const desktopAutoplayPlugin = useRef(
    Autoplay({ delay: 5000, stopOnInteraction: false, stopOnMouseEnter: true })
  );

  useEffect(() => {
    if (isMemberSignedIn()) {
      navigate({ to: target, replace: true });
      return;
    }
    if (consumeSessionExpiredNotice("member") || search.expired === "1") {
      toast.error("Your session has expired. Please log in again.");
    }
  }, [navigate, target, search.expired]);

  useEffect(() => {
    if (!carouselApi) return;
    setCurrentSlide(carouselApi.selectedScrollSnap());
    carouselApi.on("select", () => {
      setCurrentSlide(carouselApi.selectedScrollSnap());
    });
  }, [carouselApi]);

  useEffect(() => {
    if (!desktopCarouselApi) return;
    setCurrentSlide(desktopCarouselApi.selectedScrollSnap());
    desktopCarouselApi.on("select", () => {
      setCurrentSlide(desktopCarouselApi.selectedScrollSnap());
    });
  }, [desktopCarouselApi]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const cleanMobile = mobile.trim();
    if (!/^\d{10}$/.test(cleanMobile)) {
      setFormError("Please enter a valid 10-digit registered mobile number.");
      return;
    }
    if (!password || password.length < 4) {
      setFormError("Please enter your account password to sign in.");
      return;
    }
    setFormError(null);
    setBusy(true);
    try {
      await memberLogin(cleanMobile, password);
      toast.success("Welcome back");
      navigate({ to: target, replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign in failed";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  if (busy) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#FBF8FF] text-[#1B1B20] antialiased">
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col justify-between bg-[#FBF8FF] px-5 py-5">
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white p-1 shadow-sm">
                <img
                  src="/Cslogo.webp"
                  alt="Unity Credit Logo"
                  width={32}
                  height={32}
                  className="h-full w-full object-contain"
                />
              </div>
              <span className="text-[13px] font-medium leading-tight text-[#1B1B20]">
                Unity Mutually Aided Thrift &amp; Credit
              </span>
            </div>

            <span
              role="status"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D6F5E8] px-3 py-1 text-[12px] font-medium leading-4 text-[#064E3B]"
            >
              <ShieldCheck className="h-[15px] w-[15px]" aria-hidden="true" />
              <span>Secure</span>
            </span>
          </header>

          <main className="flex flex-col items-center justify-center py-6">
            <article
              aria-live="polite"
              aria-busy="true"
              className="flex w-full flex-col items-center gap-6 rounded-[20px] border border-[#C6C5D2]/70 bg-white p-5 text-center shadow-[0_12px_32px_-8px_rgba(0,20,86,0.08)]"
            >
              <div className="relative flex h-24 w-24 items-center justify-center">
                <svg
                  viewBox="0 0 96 96"
                  className="absolute inset-0 h-24 w-24 text-[#E9E7EE]"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="48" cy="48" r="42" stroke="currentColor" strokeWidth="4" />
                </svg>
                <svg
                  viewBox="0 0 96 96"
                  className="absolute inset-0 h-24 w-24 animate-spin text-[#001456] [animation-duration:1.1s] motion-reduce:animate-none"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="48"
                    cy="48"
                    r="42"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="78 186"
                  />
                </svg>
                <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-full bg-[#D9DEFF] text-[#001456]">
                  <Lock className="h-7 w-7" aria-hidden="true" />
                </div>
              </div>

              <div className="flex max-w-xs flex-col gap-1">
                <h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.2px] text-[#1B1B20]">
                  Signing you in
                </h1>
                <p className="text-[14px] leading-[20px] text-[#454650]">
                  Verifying your member credentials and preparing your account.
                </p>
              </div>

              <ul
                className="flex w-full flex-col gap-3 rounded-[16px] border border-[#C6C5D2]/50 bg-[#F5F2F9] p-4 text-left"
                aria-label="Sign-in progress"
              >
                <li className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-[#0D6E52]" aria-hidden="true" />
                    <span className="text-[13px] font-medium leading-[18px] text-[#1B1B20]">
                      Mobile number verified
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[13px] font-medium leading-[18px] text-[#0D6E52] tabular-nums">
                    Done
                  </span>
                </li>

                <li className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <RefreshCw
                      className="h-[18px] w-[18px] shrink-0 animate-spin text-[#001456] motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    <span className="text-[13px] font-medium leading-[18px] text-[#001456]">
                      Securing member session
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[13px] font-medium leading-[18px] text-[#001456] tabular-nums">
                    Active
                  </span>
                </li>

                <li className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Circle className="h-[18px] w-[18px] shrink-0 text-[#454650]/60" aria-hidden="true" />
                    <span className="text-[13px] font-medium leading-[18px] text-[#454650]">
                      Loading account summary
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[13px] font-medium leading-[18px] text-[#454650] tabular-nums">
                    Next
                  </span>
                </li>
              </ul>
            </article>
          </main>

          <footer className="flex items-center justify-center gap-1.5 py-2 text-[#454650]">
            <LockKeyhole className="h-4 w-4 text-[#0D6E52]" aria-hidden="true" />
            <span className="text-[13px] leading-[18px] text-[#454650]">
              Protected by 256-bit encrypted connection
            </span>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-[#FBF8FF] text-[#191B23] antialiased lg:bg-[#F4F7FC]">
      {/* Desktop Split-Screen Layout (lg and above) */}
      <div className="hidden min-h-[100dvh] lg:grid lg:grid-cols-12">
        {/* Left Brand & Member Benefits Panel */}
        <aside className="flex flex-col justify-between gap-8 bg-[#0F1E4A] p-8 text-white lg:col-span-5 lg:p-12">
          <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white p-1 shadow-sm">
                  <img
                    src="/Cslogo.webp"
                    alt="Unity Credit Logo"
                    width={36}
                    height={36}
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <p className="text-[16px] font-semibold leading-[22px] text-white">Unity Portal</p>
                  <p className="text-[12px] leading-[16px] text-[#B5C4FF]">
                    Unity Mutually Aided Thrift &amp; Credit
                  </p>
                </div>
              </div>
              <span
                role="status"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[12px] font-medium leading-4 text-[#065F46]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Secure</span>
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <h1 className="text-[40px] font-bold leading-[48px] tracking-[-0.75px] text-white">
                Member Login
              </h1>
              <p className="max-w-prose text-[15px] leading-[22px] text-[#B5C4FF]">
                Sign in with your registered mobile number and password to manage savings, deposits, loans, and transfers.
              </p>
            </div>
          </div>

          {/* Member Benefits & Schemes Showcase */}
          <section className="flex flex-col gap-4" aria-label="Member Benefits and Schemes">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#3C28B8]">
                  <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
                </span>
                <h2 className="text-[18px] font-semibold leading-[24px] tracking-[-0.15px] text-white">
                  Member Benefits &amp; Schemes
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => desktopCarouselApi?.scrollPrev()}
                  aria-label="Previous scheme"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#4B5C95] text-white transition-colors duration-150 hover:bg-[#0039A8]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="text-[12px] font-medium leading-4 text-[#B5C4FF] tabular-nums">
                  {currentSlide + 1} / {MEMBER_ADS.length}
                </span>
                <button
                  type="button"
                  onClick={() => desktopCarouselApi?.scrollNext()}
                  aria-label="Next scheme"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#4B5C95] text-white transition-colors duration-150 hover:bg-[#0039A8]"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <Carousel
              setApi={setDesktopCarouselApi}
              plugins={[desktopAutoplayPlugin.current]}
              opts={{ loop: true, align: "start" }}
              className="w-full"
            >
              <CarouselContent className="-ml-3">
                {MEMBER_ADS.map((ad, idx) => (
                  <CarouselItem key={ad.id} className="basis-full pl-3">
                    <article className="overflow-hidden rounded-[16px] bg-white text-[#191B23] shadow-md">
                      <div className="relative h-48 overflow-hidden bg-[#1A2B6D]">
                        {!failedImages[ad.id] ? (
                          <img
                            src={ad.image}
                            alt={ad.alt}
                            width={800}
                            height={450}
                            loading={idx === 0 ? "eager" : "lazy"}
                            decoding="async"
                            onError={() => setFailedImages((prev) => ({ ...prev, [ad.id]: true }))}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center p-6 text-center text-xs font-medium text-[#DCE2FF]">
                            {ad.title}
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F1E4A]/80 via-transparent to-transparent" />
                        {ad.badge && (
                          <span className="absolute bottom-3 left-4 inline-flex items-center rounded-full bg-[#D1FAE5] px-3 py-1 text-[12px] font-medium leading-4 text-[#065F46]">
                            {ad.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-4 p-5">
                        <div>
                          <h3 className="text-[16px] font-semibold leading-[22px] text-[#191B23]">
                            {ad.title}
                          </h3>
                          <p className="text-[12px] leading-[16px] text-[#434655]">{ad.subtitle}</p>
                        </div>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0039A8] text-white">
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    </article>
                  </CarouselItem>
                ))}
              </CarouselContent>
            </Carousel>
          </section>
        </aside>

        {/* Right Sign-In Workspace */}
        <main className="flex items-center justify-center p-8 lg:col-span-7 lg:p-12">
          <article className="flex w-full max-w-md flex-col gap-6 rounded-[20px] border border-[#D5DCE8] bg-white p-8 shadow-sm">
            <header className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-[22px] font-bold leading-[28px] tracking-[-0.25px] text-[#191B23]">
                  Sign in
                </h2>
                <p className="text-[14px] leading-[20px] text-[#434655]">
                  Your registered mobile number is your login ID.
                </p>
              </div>
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F5FB] text-[#0039A8]"
                aria-hidden="true"
              >
                <LogIn className="h-4 w-4" />
              </span>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-medium leading-[16px] tracking-[0.2px] text-[#191B23]">
                  Registered mobile number
                </span>
                <div className="flex items-stretch overflow-hidden rounded-[12px] border border-[#D5DCE8] bg-[#F3F5FB] transition-colors duration-150 focus-within:border-[#0039A8] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0039A8]/20">
                  <span className="inline-flex items-center border-r border-[#D5DCE8] px-3.5 text-[14px] font-semibold text-[#434655] tabular-nums">
                    +91
                  </span>
                  <input
                    id="desktop-mobile-input"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="tel-national"
                    placeholder="Enter 10-digit mobile number"
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value.replace(/\D/g, "").slice(0, 10));
                      if (formError) setFormError(null);
                    }}
                    className="w-full border-0 bg-transparent px-4 py-3 text-[14px] leading-[20px] text-[#191B23] tabular-nums placeholder:text-[#737686] focus:outline-none focus:ring-0"
                  />
                </div>
              </label>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="desktop-login-password"
                    className="text-[12px] font-medium leading-[16px] tracking-[0.2px] text-[#191B23]"
                  >
                    Password
                  </label>
                  <Link
                    to="/member/forgot-password"
                    className="text-[12px] font-medium leading-[16px] text-[#0039A8] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 h-4 w-4 text-[#737686]" aria-hidden="true" />
                  <input
                    id="desktop-login-password"
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full rounded-[12px] border border-[#D5DCE8] bg-[#F3F5FB] py-3 pl-11 pr-11 text-[14px] leading-[20px] text-[#191B23] transition-colors duration-150 placeholder:text-[#737686] focus:border-[#0039A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0039A8]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 text-[#737686] hover:text-[#191B23]"
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-[6px] bg-[#FFDAD6] px-3 py-2 text-[13px] leading-[18px] text-[#93000A]"
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#0039A8] px-6 py-3.5 text-[14px] font-semibold leading-[20px] text-white transition-colors duration-150 hover:bg-[#0B4ED9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0039A8] focus-visible:ring-offset-2 disabled:opacity-70"
              >
                <span>Sign in</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <footer className="flex items-center justify-between gap-2 border-t border-[#D5DCE8] pt-4 text-[#434655]">
              <span className="text-[12px] leading-[16px]">Protected by 256-bit SSL encryption</span>
              <span className="font-mono text-[13px] font-medium text-[#737686]">UCS-PORTAL</span>
            </footer>
          </article>
        </main>
      </div>

      {/* Mobile Layout (below lg) */}
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col bg-[#FBF8FF] text-[#1B1B20] lg:hidden">
        <header className="relative overflow-hidden bg-[#001456] px-5 pb-12 pt-5 text-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#1A2B6D] opacity-70"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -left-12 h-40 w-40 rounded-full bg-[#1A2B6D] opacity-40"
          />

          <div className="relative z-10 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white p-1 shadow-sm">
                  <img
                    src="/Cslogo.webp"
                    alt="Unity Credit Logo"
                    width={32}
                    height={32}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    className="h-full w-full object-contain"
                  />
                </div>
                <span className="text-[13px] font-medium leading-tight text-white">
                  Unity Mutually Aided Thrift &amp; Credit
                </span>
              </div>

              <span
                role="status"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D6F5E8] px-3 py-1 text-[12px] font-medium leading-4 text-[#064E3B]"
              >
                <ShieldCheck className="h-[15px] w-[15px]" aria-hidden="true" />
                <span>Secure</span>
              </span>
            </div>

            <div className="flex flex-col gap-1 pt-1">
              <h1 className="text-[28px] font-semibold leading-[34px] tracking-[-0.3px] text-white">
                Member Login
              </h1>
              <p className="text-[14px] leading-[20px] text-[#DCE2FF]">
                Sign in with your registered mobile number and password.
              </p>
            </div>
          </div>
        </header>

        <main className="relative z-20 -mt-6 flex flex-1 flex-col gap-6 px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
          <article className="flex w-full flex-col gap-4 rounded-[20px] border border-[#C6C5D2]/60 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(0,20,86,0.10)]">
            <header className="flex flex-col gap-1">
              <h2 className="text-[20px] font-semibold leading-[26px] tracking-[-0.1px] text-[#1B1B20]">
                Sign in
              </h2>
              <p className="text-[13px] leading-[18px] text-[#454650]">
                Your registered mobile number is your login ID.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <label className="flex w-full flex-col gap-1">
                <span className="text-[13px] font-medium leading-[18px] text-[#1B1B20]">
                  Registered mobile number
                </span>
                <div className="flex items-center rounded-[12px] border border-[#C6C5D2] bg-[#F5F2F9] transition-colors duration-150 focus-within:border-[#001456] focus-within:ring-2 focus-within:ring-[#001456]/15">
                  <span className="select-none border-r border-[#C6C5D2] px-3 py-3 font-mono text-[13px] font-medium leading-[18px] text-[#454650] tabular-nums">
                    +91
                  </span>
                  <input
                    id="mobile-input"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="tel-national"
                    placeholder="Enter 10-digit mobile number"
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value.replace(/\D/g, "").slice(0, 10));
                      if (formError) setFormError(null);
                    }}
                    className="w-full border-0 bg-transparent px-3 py-3 text-[14px] leading-[20px] text-[#1B1B20] tabular-nums placeholder:text-[#454650]/70 focus:outline-none focus:ring-0"
                  />
                </div>
              </label>

              <div className="flex w-full flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="password-input"
                    className="text-[13px] font-medium leading-[18px] text-[#1B1B20]"
                  >
                    Password
                  </label>
                  <Link
                    to="/member/forgot-password"
                    className="rounded-[6px] text-[13px] font-medium leading-[18px] text-[#001456] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456]"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="flex items-center rounded-[12px] border border-[#C6C5D2] bg-[#F5F2F9] px-3 transition-colors duration-150 focus-within:border-[#001456] focus-within:ring-2 focus-within:ring-[#001456]/15">
                  <Lock className="mr-2 h-[18px] w-[18px] shrink-0 text-[#454650]" aria-hidden="true" />
                  <input
                    id="password-input"
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full border-0 bg-transparent px-0 py-3 text-[14px] leading-[20px] text-[#1B1B20] placeholder:text-[#454650]/70 focus:outline-none focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="rounded-[6px] p-1 text-[#454650] transition-colors duration-150 hover:text-[#1B1B20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456]"
                  >
                    {show ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-[6px] bg-[#FFDAD6] px-3 py-2 text-[13px] leading-[18px] text-[#93000A]"
                >
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#001456] px-5 py-3 text-[15px] font-semibold leading-[20px] text-white transition-colors duration-150 hover:bg-[#1A2B6D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456] focus-visible:ring-offset-2 active:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
          </article>

          <section aria-label="Member Benefits and Schemes" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D9DEFF] text-[#141A33]"
                  aria-hidden="true"
                >
                  <Sparkles className="h-4 w-4" />
                </span>
                <h2 className="text-[15px] font-semibold leading-[20px] text-[#1B1B20]">
                  Member Benefits &amp; Schemes
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => carouselApi?.scrollPrev()}
                  aria-label="Previous scheme"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C6C5D2] bg-white text-[#1B1B20] transition-colors duration-150 hover:bg-[#F5F2F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456]"
                >
                  <ChevronLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>

                <span className="px-1 font-mono text-[13px] font-medium leading-[18px] text-[#454650] tabular-nums">
                  {currentSlide + 1} / {MEMBER_ADS.length}
                </span>

                <button
                  type="button"
                  onClick={() => carouselApi?.scrollNext()}
                  aria-label="Next scheme"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C6C5D2] bg-white text-[#1B1B20] transition-colors duration-150 hover:bg-[#F5F2F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001456]"
                >
                  <ChevronRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              </div>
            </div>

            <Carousel
              setApi={setCarouselApi}
              plugins={[autoplayPlugin.current]}
              opts={{ loop: true, align: "start" }}
              className="w-full"
            >
              <CarouselContent className="-ml-3">
                {MEMBER_ADS.map((ad, idx) => (
                  <CarouselItem key={ad.id} className="basis-full pl-3">
                    <article className="w-full overflow-hidden rounded-[20px] border border-[#C6C5D2]/40 bg-[#001456] shadow-[0_12px_28px_-8px_rgba(0,20,86,0.18)]">
                      <div className="relative h-44 w-full overflow-hidden bg-[#1A2B6D]">
                        {!failedImages[ad.id] ? (
                          <img
                            src={ad.image}
                            alt={ad.alt}
                            width={800}
                            height={450}
                            loading={idx === 0 ? "eager" : "lazy"}
                            decoding="async"
                            onError={() => setFailedImages((prev) => ({ ...prev, [ad.id]: true }))}
                            className="h-full w-full object-cover object-center"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center p-6 text-center text-xs font-medium text-[#DCE2FF]">
                            {ad.title}
                          </div>
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#001456] via-[#001456]/70 to-transparent"
                        />
                        {ad.badge && (
                          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#D6F5E8] px-3 py-1 text-[12px] font-medium leading-4 text-[#064E3B] shadow-sm">
                            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{ad.badge}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1 bg-[#001456] px-5 pb-4 pt-1">
                        <h3 className="text-[18px] font-semibold leading-[24px] tracking-[-0.1px] text-white">
                          {ad.title}
                        </h3>
                        <p className="text-[13px] leading-[18px] text-[#DCE2FF]">
                          {ad.subtitle}
                        </p>
                      </div>
                    </article>
                  </CarouselItem>
                ))}
              </CarouselContent>
            </Carousel>

            <div className="flex items-center justify-center gap-1 pt-1" role="tablist" aria-label="Scheme slides">
              {MEMBER_ADS.map((_, index) => {
                const active = currentSlide === index;
                return (
                  <button
                    key={index}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Slide ${index + 1}`}
                    onClick={() => carouselApi?.scrollTo(index)}
                    className={`h-1.5 rounded-full transition-all duration-150 ${
                      active ? "w-6 bg-[#001456]" : "w-1.5 bg-[#C6C5D2]"
                    }`}
                  />
                );
              })}
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
