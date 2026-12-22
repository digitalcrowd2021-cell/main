import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ClipboardCheck,
  Download,
  Eye,
  HeartHandshake,
  Headset,
  Landmark,
  LogIn,
  Mail,
  MapPin,
  Navigation,
  Pause,
  Phone,
  PiggyBank,
  Play,
  ReceiptText,
  Scale,
  ShieldCheck,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/api-transport";
import { PublicLayout } from "@/components/public/public-layout";
import { FaqAccordion, Reveal } from "@/components/public/public-sections";
import { CommunityIllustration, MobileAppIllustration } from "@/components/public/illustrations";
import { HeroShowcase } from "@/components/public/hero-showcase";
import { HOME_FAQS, OFFICIAL_SOCIETY, usePublicSiteInfo } from "@/components/public/site-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        name: "description",
        content:
          "Member-owned thrift and credit co-operative society in Adilabad (Reg. TG/ADB/MACS/2026-10/CRDT). Savings, Fixed Deposit, Recurring Deposit, Daily Deposit and small business loans for registered members.",
      },
      { property: "og:title", content: "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      {
        property: "og:description",
        content:
          "Building a stronger financial future through savings, responsible credit and collective community growth.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/" }],
  }),
  component: HomePage,
});

const HERO_SLIDES = [
  {
    eyebrow: "YOUR TRUST. OUR COMMITMENT.",
    title: "Together, We Grow. Together, We Prosper.",
    highlight: null as string | null,
    description:
      "Building a stronger financial future through savings, responsible credit and collective community growth.",
    primaryCta: { label: "Become a Member", to: "/membership" as const, tone: "bg-[#4F46E5] hover:bg-[#006C4A] text-white" },
    secondaryCta: { label: "Explore Our Services", href: "#financial-services" },
    footnote: "Registered under the Telangana MACS Act, 1995 (Regd. No. TG/ADB/MACS/2026-10/CRDT).",
    gradient: "from-[#101D3D] via-[#172855] to-[#1E3A8A]/70",
    image: "/hero/hero-slide-1.webp",
    imageAlt: "Unity Co-operative Society community members and shopkeepers smiling outside the society building",
    badgeTitle: "Member-Owned Co-operative",
    badgeSub: "Savings · FD · RD · Daily Deposit · Loans",
  },
  {
    eyebrow: "EMPOWERING NEW IDEAS",
    title: "Your Business Dream. Our Support.",
    highlight: "Zero-Interest Loan Facility Up to ₹1,00,000",
    description:
      "Supporting eligible members with new business ideas and small enterprise opportunities.",
    primaryCta: { label: "Explore Loan Facilities", to: "/loan-services" as const, tone: "bg-[#006C4A] hover:bg-[#4F46E5] text-white" },
    secondaryCta: { label: "Visit Our Office", href: "#visit-office" },
    footnote: "Subject to scheme availability, eligibility, applicable terms and society approval.",
    gradient: "from-[#101D3D] via-[#112A46] to-[#006C4A]/70",
    image: "/hero/hero-slide-2.webp",
    imageAlt: "Local small business owner and entrepreneur thriving with Unity Credit support",
    badgeTitle: "Zero-Interest Business Credit",
    badgeSub: "Up to ₹1,00,000 for eligible members",
  },
  {
    eyebrow: "BUILD YOUR TOMORROW",
    title: "Small Savings. Meaningful Progress.",
    highlight: null as string | null,
    description:
      "Develop disciplined savings habits and work towards your future financial goals with Unity.",
    primaryCta: { label: "Explore Savings", to: "/savings-account" as const, tone: "bg-[#4F46E5] hover:bg-[#006C4A] text-white" },
    secondaryCta: { label: "Become a Member", href: "/membership" },
    footnote: "Financial services exclusively available to eligible registered members.",
    gradient: "from-[#101D3D] via-[#1B2252] to-[#4F46E5]/60",
    image: "/hero/hero-slide-3.webp",
    imageAlt: "Indian family reviewing their savings passbook and financial plans together",
    badgeTitle: "Disciplined Family Savings",
    badgeSub: "Passbook & mobile app tracking",
  },
] as const;

type GalleryPreviewItem = {
  id: string;
  title: string;
  category: string;
  thumb_url: string;
};

function HomePage() {
  const { data } = usePublicSiteInfo();
  const society = data?.society ?? OFFICIAL_SOCIETY;
  const androidDownloadUrl = data?.androidDownloadUrl ?? null;

  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, [paused]);

  const galleryQuery = useQuery<{ items: GalleryPreviewItem[] }>({
    queryKey: ["public-gallery-home-preview"],
    enabled: typeof window !== "undefined",
    staleTime: 60_000,
    retry: 0,
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/public/gallery`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("Gallery unavailable");
      return res.json();
    },
  });

  const galleryItems = (galleryQuery.data?.items ?? []).slice(0, 4);
  const activeSlide = HERO_SLIDES[slideIdx] ?? HERO_SLIDES[0];

  return (
    <PublicLayout>
      {/* Structured Data (Organization) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: OFFICIAL_SOCIETY.fullName,
            alternateName: OFFICIAL_SOCIETY.shortName,
            url: OFFICIAL_SOCIETY.website,
            logo: "https://unitycredit.in/Cslogo.webp",
            telephone: OFFICIAL_SOCIETY.mobile,
            email: OFFICIAL_SOCIETY.email,
            address: {
              "@type": "PostalAddress",
              streetAddress: "#2-3-99, Bokkalguda",
              addressLocality: "Adilabad",
              postalCode: "504001",
              addressRegion: "Telangana",
              addressCountry: "IN",
            },
          }),
        }}
      />

      {/* 3. Cinematic 3-Slide Hero Banner */}
      <section
        aria-label="Featured Highlights"
        className="relative flex min-h-[440px] w-full items-center overflow-hidden bg-[#101D3D] pb-14 pt-10 text-white sm:h-[460px] sm:pb-16 sm:pt-12 lg:h-[480px]"
      >
        <img
          key={activeSlide.image}
          src={activeSlide.image}
          alt={activeSlide.imageAlt}
          loading="eager"
          className="uc-public-page-enter pointer-events-none absolute inset-0 h-full w-full object-cover object-center sm:object-[72%_center]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#101D3D]/95 via-[#101D3D]/85 to-[#101D3D]/55 lg:bg-gradient-to-r lg:from-[#101D3D] lg:via-[#101D3D]/90 lg:via-45% lg:to-[#101D3D]/25"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-12">
          {/* Left: Slide Content */}
          <div key={slideIdx} className="uc-public-page-enter flex max-w-2xl flex-col gap-4">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#E8F7EF]">
              {activeSlide.eyebrow}
            </span>
            <h1
              className="text-balance text-[clamp(2rem,4.5vw,3.5rem)] font-extrabold leading-[1.12] tracking-tight text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              {activeSlide.title}
            </h1>
            {activeSlide.highlight && (
              <p
                className="text-xl font-bold text-[#E8F7EF] sm:text-2xl"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                {activeSlide.highlight}
              </p>
            )}
            <p className="max-w-xl text-pretty text-[16px] leading-[26px] text-white/85 sm:text-[18px] sm:leading-[28px]">
              {activeSlide.description}
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to={activeSlide.primaryCta.to}
                className={`group inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-6 py-3 text-[15px] font-semibold shadow-md transition-all active:scale-[0.98] ${activeSlide.primaryCta.tone}`}
              >
                <span>{activeSlide.primaryCta.label}</span>
                <ArrowRight className="size-4.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <a
                href={activeSlide.secondaryCta.href}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-white/30 bg-[#101D3D]/50 px-6 py-3 text-[15px] font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                {activeSlide.secondaryCta.label}
              </a>
            </div>
            <p className="text-[13px] leading-5 text-white/75">{activeSlide.footnote}</p>

            {/* Slide Controls */}
            <div className="flex items-center justify-between gap-4 pt-3">
              <div className="flex items-center gap-2.5">
                {HERO_SLIDES.map((s, i) => (
                  <button
                    key={s.eyebrow}
                    type="button"
                    onClick={() => setSlideIdx(i)}
                    aria-label={`Slide ${i + 1}: ${s.title}`}
                    className={`h-2.5 rounded-full transition-all ${
                      i === slideIdx ? "w-8 bg-white" : "w-2.5 bg-white/40 hover:bg-white/70"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                  aria-label="Previous slide"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#101D3D]/70 text-white transition-colors hover:bg-[#4F46E5]"
                >
                  <ChevronLeft className="size-4.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? "Play slideshow" : "Pause slideshow"}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#101D3D]/70 text-white transition-colors hover:bg-[#4F46E5]"
                >
                  {paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                  aria-label="Next slide"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#101D3D]/70 text-white transition-colors hover:bg-[#4F46E5]"
                >
                  <ChevronRight className="size-4.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Floating Quick Services Bar */}
      <section aria-label="Quick Services" className="relative z-30 mx-auto -mt-7 max-w-[1320px] px-4 sm:px-6 lg:px-12">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E2E8F0] bg-white p-2.5 shadow-lg sm:grid-cols-3 lg:grid-cols-6 lg:p-3">
          {[
            { to: "/savings-account" as const, label: "Savings", sub: "Explore", icon: PiggyBank, bg: "bg-[#E8F7EF]", hover: "hover:bg-[#E8F7EF]", iconColor: "text-[#006C4A]" },
            { to: "/fixed-deposit" as const, label: "Fixed Dep.", sub: "Structured", icon: Wallet, bg: "bg-[#FEF3C7]", hover: "hover:bg-[#FEF3C7]", iconColor: "text-[#78350F]" },
            { to: "/recurring-deposit" as const, label: "Recurring", sub: "Monthly", icon: CalendarClock, bg: "bg-[#EEECFF]", hover: "hover:bg-[#EEECFF]", iconColor: "text-[#4F46E5]" },
            { to: "/daily-deposit" as const, label: "Daily Dep.", sub: "Doorstep", icon: CalendarRange, bg: "bg-[#EFF6FF]", hover: "hover:bg-[#EFF6FF]", iconColor: "text-[#1E3A8A]" },
            { to: "/loan-services" as const, label: "Loans", sub: "In-Office", icon: Store, bg: "bg-[#ECFDF5]", hover: "hover:bg-[#ECFDF5]", iconColor: "text-[#065F46]" },
            { to: "/membership" as const, label: "Membership", sub: "Join Unity", icon: Users, bg: "bg-[#EEECFF]", hover: "hover:bg-[#EEECFF]", iconColor: "text-[#101D3D]" },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`group flex min-h-[44px] flex-col items-center justify-center gap-1.5 rounded-lg p-2.5 text-center transition-colors lg:flex-row lg:justify-start lg:gap-3 lg:px-3.5 lg:py-3 lg:text-left ${item.hover}`}
            >
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${item.bg} ${item.iconColor}`}>
                <item.icon className="size-5" aria-hidden="true" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[12px] font-semibold text-[#101D3D] sm:text-[13px]">
                  {item.label}
                </span>
                <span className="hidden text-[11px] font-medium text-[#64748B] lg:block">{item.sub}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Trust & Identity Strip */}
      <section aria-label="Society Identity" className="mx-auto max-w-[1320px] px-4 pb-4 pt-10 sm:px-6 lg:px-12 lg:pt-12">
        <div className="grid grid-cols-1 gap-4 border-b border-[#E2E8F0] pb-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {[
            { label: "Registered Co-operative Society", icon: Scale, color: "text-[#4F46E5]" },
            { label: "Member-Owned Organization", icon: HeartHandshake, color: "text-[#006C4A]" },
            { label: "Responsible Financial Services", icon: ShieldCheck, color: "text-[#4F46E5]" },
            { label: "Community-Focused Growth", icon: TrendingUp, color: "text-[#006C4A]" },
          ].map((item, i) => (
            <div
              key={item.label}
              className={`flex items-center gap-3 ${i > 0 ? "lg:border-l lg:border-[#E2E8F0] lg:pl-8" : ""}`}
            >
              <item.icon className={`size-5 shrink-0 ${item.color}`} aria-hidden="true" />
              <span className="text-[15px] font-semibold text-[#101D3D]">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Financial Services — Asymmetric Bento Grid */}
      <section id="financial-services" className="scroll-mt-24 mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-12 lg:py-20">
        <Reveal>
          <div className="mb-10 flex flex-col justify-between gap-4 lg:mb-12 lg:flex-row lg:items-end lg:gap-8">
            <div className="flex max-w-2xl flex-col gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#4F46E5]">
                OUR FINANCIAL SERVICES
              </span>
              <h2
                className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold leading-[1.16] text-[#101D3D]"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                Financial Solutions for Every Stage of Life.
              </h2>
            </div>
            <p className="max-w-md text-pretty text-[15px] leading-[24px] text-[#64748B]">
              Thoughtfully structured thrift, deposit, and member credit facilities built around the everyday needs of families and local enterprises.
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 lg:grid-cols-12 lg:gap-6">
          {/* Featured: Savings Account */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0]/80 bg-[#E8F7EF] p-7 transition-all hover:shadow-lg md:col-span-2 lg:col-span-6 lg:row-span-2 lg:p-10">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#004D34]">
                  Featured Thrift Account
                </span>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#006C4A] shadow-xs lg:h-14 lg:w-14">
                  <PiggyBank className="size-7" aria-hidden="true" />
                </div>
              </div>
              <h3
                className="text-2xl font-bold text-[#004D34] lg:text-4xl"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                Savings Account
              </h3>
              <p className="max-w-md text-pretty text-[16px] leading-[26px] text-[#004D34]/85 lg:text-[18px]">
                Build a steady habit of saving for household milestones, education, and emergencies with clear passbook tracking and member-first support.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#004D34]/15 pt-6">
              <Link
                to="/savings-account"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#006C4A] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#101D3D]"
              >
                <span>Learn More</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <div className="flex items-center gap-2 text-[#004D34]">
                <BookOpen className="size-4.5" aria-hidden="true" />
                <span className="text-xs font-semibold">Digital &amp; Passbook Ready</span>
              </div>
            </div>
          </article>

          {/* Fixed Deposit */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0]/80 bg-[#FEF3C7] p-6 transition-all hover:shadow-md lg:col-span-3 lg:p-7">
            <div className="flex flex-col gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#78350F] shadow-xs">
                <Wallet className="size-6" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-bold text-[#78350F]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Fixed Deposit
              </h3>
              <p className="text-[14px] leading-[21px] text-[#78350F]/85">
                Plan your future with structured lump-sum term deposits tailored to member goals.
              </p>
            </div>
            <Link
              to="/fixed-deposit"
              className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-[#78350F] hover:underline"
            >
              <span>Explore Fixed Deposit</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>

          {/* Recurring Deposit */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0]/80 bg-[#EEECFF] p-6 transition-all hover:shadow-md lg:col-span-3 lg:p-7">
            <div className="flex flex-col gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#4F46E5] shadow-xs">
                <CalendarClock className="size-6" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Recurring Deposit
              </h3>
              <p className="text-[14px] leading-[21px] text-[#101D3D]/85">
                Turn small monthly contributions into meaningful, disciplined progress over time.
              </p>
            </div>
            <Link
              to="/recurring-deposit"
              className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-[#4F46E5] hover:underline"
            >
              <span>Explore Recurring</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>

          {/* Daily Deposit */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0]/80 bg-[#EFF6FF] p-6 transition-all hover:shadow-md lg:col-span-3 lg:p-7">
            <div className="flex flex-col gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#1E3A8A] shadow-xs">
                <CalendarRange className="size-6" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-bold text-[#1E3A8A]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Daily Deposit
              </h3>
              <p className="text-[14px] leading-[21px] text-[#1E3A8A]/85">
                Convenient daily savings collection built for shopkeepers and daily earners.
              </p>
            </div>
            <Link
              to="/daily-deposit"
              className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-[#1E3A8A] hover:underline"
            >
              <span>Explore Daily Deposit</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>

          {/* Loan Facilities */}
          <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0]/80 bg-[#ECFDF5] p-6 transition-all hover:shadow-md lg:col-span-3 lg:p-7">
            <div className="flex flex-col gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#065F46] shadow-xs">
                <Store className="size-6" aria-hidden="true" />
              </div>
              <h3 className="text-xl font-bold text-[#065F46]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                Loan Facilities
              </h3>
              <p className="text-[14px] leading-[21px] text-[#065F46]/85">
                Responsible member credit and startup support handled directly at our office.
              </p>
            </div>
            <Link
              to="/loan-services"
              className="mt-6 inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-semibold text-[#065F46] hover:underline"
            >
              <span>Explore Loans</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>

          {/* Society Membership Banner Card */}
          <article className="group flex flex-col justify-between gap-6 rounded-2xl border border-[#E2E8F0] bg-white p-6 transition-all hover:shadow-md md:col-span-2 lg:col-span-12 lg:flex-row lg:items-center lg:p-8">
            <div className="flex items-start gap-4 sm:items-center sm:gap-6">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#EEECFF] text-[#101D3D]">
                <Users className="size-7" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-xl font-bold text-[#101D3D] sm:text-2xl" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  Society Membership
                </h3>
                <p className="max-w-2xl text-[15px] leading-[24px] text-[#64748B]">
                  Become a registered member of our co-operative community to access thrift, deposit, and responsible credit services.
                </p>
              </div>
            </div>
            <Link
              to="/membership"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 text-[13px] font-semibold text-[#101D3D] transition-colors hover:border-[#4F46E5] hover:bg-[#4F46E5] hover:text-white"
            >
              <span>Explore Membership</span>
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </article>
        </div>
      </section>

      {/* 7. About Unity — Editorial Section */}
      <section className="border-y border-[#E2E8F0] bg-white py-14 lg:py-20">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-14 lg:px-12">
          <Reveal className="lg:col-span-6">
            <CommunityIllustration />
          </Reveal>
          <Reveal delayMs={80} className="flex flex-col gap-5 lg:col-span-6">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#006C4A]">
              ROOTED IN COMMUNITY
            </span>
            <h2
              className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold leading-[1.16] text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              More Than Financial Services. A Community Growing Together.
            </h2>
            <p className="text-pretty text-[16px] leading-[26px] text-[#64748B] sm:text-[18px] sm:leading-[28px]">
              {OFFICIAL_SOCIETY.fullName} is a member-owned organization committed to disciplined savings, responsible credit and mutual growth.
            </p>
            <div className="grid grid-cols-1 gap-3.5 pt-2 sm:grid-cols-2">
              {[
                { label: "Member-first approach", icon: Users, color: "text-[#4F46E5]" },
                { label: "Transparent operations", icon: Eye, color: "text-[#006C4A]" },
                { label: "Local community support", icon: HeartHandshake, color: "text-[#4F46E5]" },
                { label: "Responsible financial services", icon: ShieldCheck, color: "text-[#006C4A]" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <item.icon className={`size-5 shrink-0 ${item.color}`} aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-[#101D3D]">{item.label}</span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <Link
                to="/about-us"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#101D3D] px-6 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#4F46E5]"
              >
                <span>Discover Our Story</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 8. Startup & Small Business Support */}
      <section className="bg-gradient-to-br from-[#101D3D] via-[#101D3D] to-[#006C4A] py-14 text-white lg:py-20">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#E8F7EF]">
              TURNING IDEAS INTO OPPORTUNITIES
            </span>
            <h2
              className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold leading-[1.16] text-white"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Big Dreams Start Small.
            </h2>
            <div className="flex flex-wrap items-baseline gap-4 border-y border-white/15 py-3">
              <span
                className="text-4xl font-extrabold text-[#E8F7EF] tabular-nums sm:text-5xl"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                ₹1,00,000
              </span>
              <span
                className="text-xl font-bold text-white sm:text-2xl"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                Zero-Interest Loan Facility
              </span>
            </div>
            <p className="max-w-xl text-pretty text-[16px] leading-[26px] text-white/85 sm:text-[18px]">
              Unity supports eligible members who want to start a new business or develop their existing small enterprise.
            </p>
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/loan-services"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-6 py-3 text-[13px] font-semibold text-[#101D3D] shadow-xs transition-colors hover:bg-[#E8F7EF]"
              >
                <span>Explore Loan Facilities</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <a
                href="#visit-office"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/30 px-6 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
              >
                Visit Our Office
              </a>
            </div>
            <p className="text-[13px] leading-5 text-white/75">
              Subject to scheme availability, eligibility, applicable terms and society approval. All loan enquiries and applications are handled in person at the society office.
            </p>
          </div>

          <div className="rounded-2xl border border-white/20 bg-white/[0.07] p-6 backdrop-blur-sm lg:col-span-5">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8F7EF] text-[#004D34]">
                  <Award className="size-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#E8F7EF]">
                    In-Office Guidance
                  </p>
                  <p className="text-base font-bold text-white">Adilabad Enterprise Desk</p>
                </div>
              </div>
              <ul className="flex flex-col gap-2.5 text-[14px] text-white/90">
                <li className="rounded-lg bg-white/10 px-4 py-2.5">Working capital for local shopkeepers &amp; traders</li>
                <li className="rounded-lg bg-white/10 px-4 py-2.5">Startup business support for registered members</li>
                <li className="rounded-lg bg-white/10 px-4 py-2.5">Transparent documentation &amp; committee review</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Membership Journey */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-12 lg:py-20">
        <div className="mx-auto mb-12 flex max-w-2xl flex-col gap-3 text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#4F46E5]">
            MEMBERSHIP PROCESS
          </span>
          <h2
            className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold text-[#101D3D]"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            Become Part of Unity.
          </h2>
          <p className="text-[15px] leading-[24px] text-[#64748B]">
            Joining our co-operative society is a personal, transparent process completed at our Adilabad office, subject to eligibility and society verification.
          </p>
        </div>

        <div className="relative grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
          <div
            className="pointer-events-none absolute left-[16%] right-[16%] top-12 hidden h-0.5 bg-[#E2E8F0] md:block"
            aria-hidden="true"
          />
          {[
            {
              step: "Step 01",
              title: "Visit Our Office",
              desc: `Meet our team at #2-3-99, Bokkalguda, Adilabad (${society.officeHours}) to understand membership terms.`,
              icon: MapPin,
              badgeBg: "bg-[#EEECFF] text-[#4F46E5]",
              labelColor: "text-[#4F46E5]",
            },
            {
              step: "Step 02",
              title: "Complete Membership Formalities",
              desc: "Submit required KYC documents and the membership application form for society review and approval.",
              icon: ClipboardCheck,
              badgeBg: "bg-[#E8F7EF] text-[#006C4A]",
              labelColor: "text-[#006C4A]",
            },
            {
              step: "Step 03",
              title: "Access Eligible Member Services",
              desc: "Upon admission as a registered member, access thrift, deposit, and eligible credit facilities.",
              icon: CheckCircle2,
              badgeBg: "bg-[#EFF6FF] text-[#1E3A8A]",
              labelColor: "text-[#1E3A8A]",
            },
          ].map((item) => (
            <article
              key={item.step}
              className="relative flex flex-col items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-7 text-center"
            >
              <div
                className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white shadow-xs ${item.badgeBg}`}
              >
                <item.icon className="size-6" aria-hidden="true" />
              </div>
              <span className={`text-xs font-semibold uppercase tracking-wider ${item.labelColor}`}>
                {item.step}
              </span>
              <h3 className="text-xl font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                {item.title}
              </h3>
              <p className="text-[14px] leading-[21px] text-[#64748B]">{item.desc}</p>
            </article>
          ))}
        </div>

        <div className="mt-10 flex justify-center">
          <Link
            to="/membership"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#4F46E5] px-6 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#101D3D]"
          >
            <span>Explore Membership</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 10. Unity Digital Experience */}
      <section className="border-y border-[#E2E8F0] bg-[#EEECFF] py-14 lg:py-20">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#4F46E5]">
              UNITY DIGITAL EXPERIENCE
            </span>
            <h2
              className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Your Financial World. At Your Fingertips.
            </h2>
            <p className="max-w-xl text-[16px] leading-[26px] text-[#101D3D]/85 sm:text-[18px]">
              Stay connected to your member accounts anytime through the Unity Member Portal and official Android application.
            </p>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              {[
                { label: "Digital passbook", icon: BookOpen },
                { label: "Savings account details", icon: PiggyBank },
                { label: "Fixed and recurring deposits", icon: Wallet },
                { label: "Loan repayment schedules", icon: CalendarClock },
                { label: "Member fund transfers", icon: ArrowLeftRight },
                { label: "Transaction history", icon: ReceiptText },
              ].map((feat) => (
                <div
                  key={feat.label}
                  className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5"
                >
                  <feat.icon className="size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-[#101D3D]">{feat.label}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/member/login"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#4F46E5] px-6 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#101D3D]"
              >
                <LogIn className="size-4" aria-hidden="true" />
                <span>Member Login</span>
              </Link>
              {androidDownloadUrl ? (
                <a
                  href={androidDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-6 py-3 text-[13px] font-semibold text-[#101D3D] transition-colors hover:bg-[#F8FAFC]"
                >
                  <Download className="size-4" aria-hidden="true" />
                  <span>Download Android App</span>
                </a>
              ) : (
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white/80 px-5 py-3 text-[13px] font-semibold text-[#64748B]">
                  <Download className="size-4" aria-hidden="true" />
                  <span>Android App Coming Soon</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5">
            <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-[#101D3D] p-4 shadow-2xl">
              <MobileAppIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* 11. Photo Gallery Preview */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-12 lg:py-20">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#006C4A]">
              OUR COMMUNITY
            </span>
            <h2
              className="text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Moments That Define Our Journey.
            </h2>
          </div>
          <Link
            to="/about-us"
            hash="journey-gallery"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-[13px] font-semibold text-[#101D3D] transition-colors hover:bg-[#EEECFF]"
          >
            <span>Explore Our Gallery</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {galleryItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {galleryItems.map((item) => (
              <Link
                key={item.id}
                to="/about-us"
                hash="journey-gallery"
                className="group overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs transition-all hover:-translate-y-1 hover:shadow-md"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F8FAFC]">
                  <img
                    src={`${API_BASE_URL}${item.thumb_url.replace(/^\/api/, "")}`}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4F46E5]">
                    {item.category}
                  </p>
                  <p className="mt-1 line-clamp-1 text-sm font-bold text-[#101D3D]">{item.title}</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              { tag: "Community Outreach", title: "Connecting with families and entrepreneurs in Adilabad", tone: "bg-[#E8F7EF] text-[#004D34]" },
              { tag: "Head Office", title: "Member service desk at #2-3-99, Bokkalguda", tone: "bg-[#EEECFF] text-[#101D3D]" },
              { tag: "Society Milestones", title: "Official photographs published in Our Journey in Pictures", tone: "bg-[#EFF6FF] text-[#1E3A8A]" },
            ].map((card) => (
              <Link
                key={card.tag}
                to="/about-us"
                hash="journey-gallery"
                className={`flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] p-6 transition-all hover:-translate-y-1 hover:shadow-md ${card.tone}`}
              >
                <span className="text-xs font-semibold uppercase tracking-wide">{card.tag}</span>
                <p className="text-lg font-bold" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  {card.title}
                </p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  View Gallery <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 12. Announcements & Notices */}
      <section className="border-y border-[#E2E8F0] bg-white py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-12">
          <div className="mb-10 flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#4F46E5]">
              NOTICES &amp; UPDATES
            </span>
            <h2
              className="text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Stay Connected with Unity.
            </h2>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
            <article className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#EEECFF] px-2.5 py-1 text-xs font-semibold text-[#4F46E5]">
                    Society Notice
                  </span>
                  <span className="text-xs font-medium text-[#64748B]">Office Hours</span>
                </div>
                <h3 className="text-lg font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  Member Services &amp; Office Timings
                </h3>
                <p className="text-[14px] leading-[21px] text-[#64748B]">
                  Our Adilabad Head Office is open from {society.officeHours} for membership registration, passbook updates, and in-person enquiries.
                </p>
              </div>
              <a href="#visit-office" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4F46E5] hover:underline">
                <span>Read More</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>
            </article>

            <article className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#E8F7EF] px-2.5 py-1 text-xs font-semibold text-[#004D34]">
                    Credit Policy
                  </span>
                  <span className="text-xs font-medium text-[#64748B]">In-Office Only</span>
                </div>
                <h3 className="text-lg font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  In-Person Loan Enquiry Process
                </h3>
                <p className="text-[14px] leading-[21px] text-[#64748B]">
                  Unity does not accept online loan applications. Eligible members may enquire about loan facilities directly at the society office.
                </p>
              </div>
              <Link to="/loan-services" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4F46E5] hover:underline">
                <span>Read More</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </article>

            <article className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1E3A8A]">
                    Registration
                  </span>
                  <span className="text-xs font-medium text-[#64748B]">MACS Act, 1995</span>
                </div>
                <h3 className="text-lg font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                  Co-operative Society Governance
                </h3>
                <p className="text-[14px] leading-[21px] text-[#64748B]">
                  Registered under the Telangana MACS Act, 1995 (Regd. No. {society.registrationNumber}). Services are exclusively for registered members.
                </p>
              </div>
              <Link to="/about-us" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4F46E5] hover:underline">
                <span>Read More</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </article>
          </div>
        </div>
      </section>

      {/* 13. Frequently Asked Questions */}
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6 lg:px-12 lg:py-20">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col gap-5 lg:col-span-5">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#4F46E5]">
              FREQUENTLY ASKED QUESTIONS
            </span>
            <h2
              className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold leading-[1.16] text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Have Questions? We&apos;re Here to Help.
            </h2>
            <p className="text-[15px] leading-[24px] text-[#64748B]">
              Clear, straightforward answers about our co-operative society, membership, and office services.
            </p>
            <div className="mt-2 flex items-center gap-4 rounded-2xl border border-[#E2E8F0] bg-[#EEECFF] p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#4F46E5] text-white">
                <Headset className="size-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-[#101D3D]">Speak with our Adilabad desk</p>
                <p className="text-[14px] text-[#101D3D]/85">
                  {society.mobile} ({society.officeHours})
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <FaqAccordion items={HOME_FAQS} />
          </div>
        </div>
      </section>

      {/* 14. Visit Our Office */}
      <section id="visit-office" className="scroll-mt-24 border-t border-[#E2E8F0] bg-white py-14 lg:py-20">
        <div className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-12">
          <div className="flex flex-col gap-5 lg:col-span-6">
            <span className="text-xs font-semibold uppercase tracking-widest text-[#006C4A]">
              VISIT OUR OFFICE
            </span>
            <h2
              className="text-balance text-[clamp(1.75rem,3.5vw,2.75rem)] font-extrabold leading-[1.16] text-[#101D3D]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              Let&apos;s Build Your Future Together.
            </h2>

            <div className="grid grid-cols-1 gap-4 pt-2">
              <div className="flex items-start gap-3.5">
                <MapPin className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase text-[#64748B]">Head Office</p>
                  <p className="text-[15px] text-[#101D3D]">{society.headOffice}</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Clock className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase text-[#64748B]">Office Hours</p>
                  <p className="text-[15px] text-[#101D3D]">{society.officeHours}</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Phone className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase text-[#64748B]">Mobile</p>
                  <p className="text-[15px] text-[#101D3D]">{society.mobile}</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5">
                <Mail className="mt-0.5 size-5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase text-[#64748B]">Email</p>
                  <p className="text-[15px] text-[#101D3D]">{society.email}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <a
                href={OFFICIAL_SOCIETY.mobileHref}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#4F46E5] px-6 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#101D3D]"
              >
                <Phone className="size-4" aria-hidden="true" />
                <span>Call Our Office</span>
              </a>
              <a
                href={OFFICIAL_SOCIETY.directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3 text-[13px] font-semibold text-[#101D3D] transition-colors hover:bg-[#EEECFF]"
              >
                <Navigation className="size-4 text-[#006C4A]" aria-hidden="true" />
                <span>Get Directions</span>
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-xs lg:col-span-6">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEECFF] text-[#4F46E5]">
                  <Landmark className="size-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#006C4A]">
                    In-Person Member Services
                  </p>
                  <p className="text-lg font-bold text-[#101D3D]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
                    {society.shortName} — Adilabad
                  </p>
                </div>
              </div>
              <p className="text-[14px] leading-[22px] text-[#64748B]">
                Visit our Head Office during official hours ({society.officeHours}) for new membership registration, passbook updates, deposit renewals, and in-person loan guidance.
              </p>
              <Link
                to="/contact-us"
                className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-lg bg-[#101D3D] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#4F46E5]"
              >
                <span>Contact Details &amp; Enquiry</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
