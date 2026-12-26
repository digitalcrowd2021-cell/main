import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ArrowUp,
  CalendarClock,
  ChevronDown,
  Clock,
  Globe,
  Mail,
  Menu,
  Navigation,
  Phone,
  PiggyBank,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { OFFICIAL_SOCIETY, usePublicSiteInfo } from "./site-data";

const DEPOSIT_LINKS = [
  { to: "/fixed-deposit", label: "Fixed Deposit", icon: Wallet },
  { to: "/recurring-deposit", label: "Recurring Deposit", icon: CalendarClock },
  { to: "/daily-deposit", label: "Daily Deposit", icon: PiggyBank },
] as const;

const NAV_LINKS = [
  { to: "/", label: "Home" },
  { to: "/about-us", label: "About Us" },
  { to: "/savings-account", label: "Savings" },
  { to: "/loan-services", label: "Loans" },
  { to: "/membership", label: "Membership" },
  { to: "/contact-us", label: "Contact Us" },
] as const;

export function TopInfoBar() {
  const { data } = usePublicSiteInfo();
  const society = data?.society ?? OFFICIAL_SOCIETY;

  return (
    <div className="border-b border-white/10 bg-[#101D3D] text-white">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-3 py-1.5 text-xs sm:px-5 lg:px-6">
        {/* Mobile prioritized contact & hours */}
        <div className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 md:hidden">
          <a
            href={OFFICIAL_SOCIETY.mobileHref}
            className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-white"
          >
            <Phone className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
            <span>{society.mobile}</span>
          </a>
          <div className="inline-flex items-center gap-1.5 whitespace-nowrap text-white/90">
            <Clock className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
            <span>{society.officeHours}</span>
          </div>
        </div>

        {/* Desktop & tablet utility bar */}
        <div className="hidden w-full items-center justify-between gap-2 md:flex md:flex-wrap lg:flex-nowrap lg:gap-3 xl:gap-4 md:text-[11.5px] lg:text-[12px] xl:text-[12.5px]">
          <div className="flex items-center gap-2 lg:gap-2.5 xl:gap-3.5">
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span className="font-semibold text-white/90">
                Regd. No. {society.registrationNumber}
              </span>
            </div>
            <span className="shrink-0 text-white/30" aria-hidden="true">|</span>
            <span className="whitespace-nowrap font-medium text-white/80">
              Registered under {society.governingAct}
            </span>
          </div>

          <div className="flex items-center gap-2 lg:gap-2.5 xl:gap-3.5">
            <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span className="font-semibold text-white/90">Office Hours: {society.officeHours}</span>
            </div>
            <span className="shrink-0 text-white/30" aria-hidden="true">|</span>
            <a
              href={OFFICIAL_SOCIETY.mobileHref}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-white transition-colors hover:text-[#E8F7EF]"
            >
              <Phone className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{society.mobile}</span>
            </a>
            <span className="shrink-0 text-white/30" aria-hidden="true">|</span>
            <a
              href={OFFICIAL_SOCIETY.emailHref}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-white/90 transition-colors hover:text-[#E8F7EF]"
            >
              <Mail className="size-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{society.email}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PublicHeader() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [depositsOpen, setDepositsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isDepositActive = DEPOSIT_LINKS.some((d) => pathname === d.to);

  useEffect(() => {
    setMobileOpen(false);
    setDepositsOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDepositsOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDepositsOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const navClass = (active: boolean) =>
    `uc-v3-nav-link whitespace-nowrap text-[13px] font-semibold transition-colors ${
      active ? "is-active text-[#4F46E5]" : "text-[#101D3D] hover:text-[#4F46E5]"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-[#E2E8F0] bg-white shadow-xs">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:h-20 lg:px-12 xl:gap-8">
        <Link to="/" className="flex shrink-0 items-center gap-3">
          <img
            src={OFFICIAL_SOCIETY.logoSrc}
            alt="Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. Logo"
            width={44}
            height={44}
            decoding="async"
            className="h-9 w-9 rounded-lg border border-[#E2E8F0] bg-white object-contain p-0.5 lg:h-11 lg:w-11"
          />
          <div className="flex flex-col">
            <span
              className="text-[17px] font-bold leading-none tracking-tight text-[#101D3D] lg:text-[20px]"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              UNITY
            </span>
            <span className="mt-0.5 text-[11px] font-medium text-[#64748B] sm:text-xs">
              Thrift &amp; Credit Co-operative Society Ltd.
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-5 lg:flex xl:gap-7" aria-label="Primary Navigation">
          <Link to="/" className={navClass(pathname === "/")}>
            Home
          </Link>
          <Link to="/about-us" className={navClass(pathname === "/about-us")}>
            About Us
          </Link>
          <Link to="/savings-account" className={navClass(pathname === "/savings-account")}>
            Savings
          </Link>

          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setDepositsOpen(true)}
            onMouseLeave={() => setDepositsOpen(false)}
          >
            <button
              type="button"
              onClick={() => setDepositsOpen((prev) => !prev)}
              aria-expanded={depositsOpen}
              aria-haspopup="menu"
              className={`inline-flex items-center gap-1 ${navClass(isDepositActive)}`}
            >
              <span>Deposits</span>
              <ChevronDown
                className={`size-4 transition-transform duration-150 ${depositsOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>
            {depositsOpen && (
              <div className="absolute left-0 top-full z-50 w-56 pt-3" role="menu">
                <div className="uc-public-page-enter flex flex-col gap-1 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl">
                  {DEPOSIT_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      className={`flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors ${
                        pathname === item.to
                          ? "bg-[#EEECFF] text-[#4F46E5]"
                          : "text-[#101D3D] hover:bg-[#EEECFF]"
                      }`}
                    >
                      <item.icon className="size-4 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link to="/loan-services" className={navClass(pathname === "/loan-services")}>
            Loans
          </Link>
          <Link to="/membership" className={navClass(pathname === "/membership")}>
            Membership
          </Link>
          <Link to="/contact-us" className={navClass(pathname === "/contact-us")}>
            Contact Us
          </Link>
        </nav>

        {/* Right Actions */}
        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <Link
            to="/member/login"
            className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-[13px] font-semibold text-[#101D3D] transition-colors hover:bg-[#EEECFF]"
          >
            Member Login
          </Link>
          <Link
            to="/membership"
            className="inline-flex min-h-[42px] items-center justify-center whitespace-nowrap rounded-lg bg-[#4F46E5] px-5 py-2 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[#101D3D]"
          >
            Become a Member
          </Link>
        </div>

        {/* Tablet/Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#101D3D] transition-colors hover:bg-[#EEECFF] lg:hidden"
        >
          {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>

      {/* Tablet & Mobile Drawer */}
      {mobileOpen && (
        <div className="uc-public-page-enter border-t border-[#E2E8F0] bg-white px-4 py-4 shadow-md sm:px-6 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {[...NAV_LINKS.slice(0, 3), ...DEPOSIT_LINKS, ...NAV_LINKS.slice(3)].map((item) => {
              const active = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-[13px] font-semibold transition-colors ${
                    active ? "bg-[#EEECFF] text-[#4F46E5]" : "text-[#101D3D] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-3">
              <Link
                to="/member/login"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#101D3D]"
              >
                Member Login
              </Link>
              <Link
                to="/membership"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-[#4F46E5] text-[13px] font-semibold text-white"
              >
                Become a Member
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  const { data } = usePublicSiteInfo();
  const society = data?.society ?? OFFICIAL_SOCIETY;

  return (
    <footer className="border-t border-white/10 bg-[#101D3D] pb-10 pt-16 text-white">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-12">
        <div className="grid grid-cols-1 gap-10 border-b border-white/15 pb-12 md:grid-cols-2 lg:grid-cols-12">
          <div className="flex flex-col gap-4 lg:col-span-4">
            <div className="flex items-center gap-3">
              <img
                src={OFFICIAL_SOCIETY.logoSrc}
                alt="Unity Official Logo"
                width={44}
                height={44}
                loading="lazy"
                decoding="async"
                className="h-11 w-11 rounded-lg bg-white object-contain p-0.5"
              />
              <span
                className="text-[16px] font-bold leading-snug text-white"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                {society.fullName}
              </span>
            </div>
            <p className="text-[14px] leading-[21px] text-white/75">
              Registration No.: {society.registrationNumber}
              <br />
              Registered under the {society.governingAct}.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <Link
                to="/"
                aria-label="Website"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-[#4F46E5]"
              >
                <Globe className="size-4" aria-hidden="true" />
              </Link>
              <a
                href={OFFICIAL_SOCIETY.emailHref}
                aria-label="Email"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-[#4F46E5]"
              >
                <Mail className="size-4" aria-hidden="true" />
              </a>
              <a
                href={OFFICIAL_SOCIETY.mobileHref}
                aria-label="Phone"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-[#4F46E5]"
              >
                <Phone className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F7EF]">
              Quick Navigation
            </h3>
            <ul className="flex flex-col gap-2.5 text-[14px] text-white/80">
              <li><Link to="/" className="hover:text-white">Home</Link></li>
              <li><Link to="/about-us" className="hover:text-white">About Us</Link></li>
              <li><Link to="/membership" className="hover:text-white">Membership</Link></li>
              <li><Link to="/contact-us" className="hover:text-white">Contact Us</Link></li>
              <li><Link to="/member/login" className="hover:text-white">Member Login</Link></li>
              <li><Link to="/auth" className="hover:text-white">Staff Portal</Link></li>
            </ul>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F7EF]">
              Financial Services
            </h3>
            <ul className="flex flex-col gap-2.5 text-[14px] text-white/80">
              <li><Link to="/savings-account" className="hover:text-white">Savings Account</Link></li>
              <li><Link to="/fixed-deposit" className="hover:text-white">Fixed Deposit</Link></li>
              <li><Link to="/recurring-deposit" className="hover:text-white">Recurring Deposit</Link></li>
              <li><Link to="/daily-deposit" className="hover:text-white">Daily Deposit</Link></li>
              <li><Link to="/loan-services" className="hover:text-white">Loan Facilities</Link></li>
            </ul>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#E8F7EF]">
              Contact &amp; Office Timings
            </h3>
            <p className="text-[14px] leading-[21px] text-white/80">{society.headOffice}</p>
            <p className="text-[14px] leading-[21px] text-white/80">
              Office Hours: {society.officeHours}
            </p>
            <p className="text-[14px] leading-[21px] text-white/80">{society.mobile}</p>
            <p className="text-[14px] leading-[21px] text-white/80">{society.email}</p>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-6 pb-16 pt-8 sm:flex-row sm:items-center sm:pb-0">
          <div className="flex flex-col gap-1.5">
            <p className="text-[14px] text-white/80">
              © 2026 {society.shortName} All rights reserved.
            </p>
            <p className="text-xs text-white/65">
              Unity is a member-owned co-operative society, not a bank. Financial services are exclusively available to eligible registered members.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-4 sm:gap-6">
            <Link to="/privacy-policy" className="text-xs font-medium text-white/75 hover:text-white">
              Privacy Policy
            </Link>
            <Link to="/terms-and-conditions" className="text-xs font-medium text-white/75 hover:text-white">
              Terms &amp; Conditions
            </Link>
            <Link to="/grievance-redressal" className="text-xs font-medium text-white/75 hover:text-white">
              Grievance Redressal
            </Link>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Back to top"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#4F46E5] text-white transition-colors hover:bg-[#006C4A]"
            >
              <ArrowUp className="size-4.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function FloatingQuickActions() {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    function onScroll() {
      setShowTop(window.scrollY > 320);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      aria-label="Quick actions"
      className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white/95 p-1.5 shadow-lg backdrop-blur-md"
    >
      <a
        href={OFFICIAL_SOCIETY.mobileHref}
        aria-label="Call Unity"
        title="Call Unity"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#4F46E5] px-3.5 text-xs font-semibold text-white transition-all hover:bg-[#101D3D] active:scale-[0.97]"
      >
        <Phone className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Call Unity</span>
      </a>
      <a
        href={OFFICIAL_SOCIETY.directionsHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Get Directions"
        title="Get Directions"
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-xs font-semibold text-[#101D3D] transition-colors hover:bg-[#EEECFF] active:scale-[0.97]"
      >
        <Navigation className="size-4 shrink-0 text-[#006C4A]" aria-hidden="true" />
        <span className="hidden sm:inline">Directions</span>
      </a>
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Back to Top"
          title="Back to Top"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#101D3D] text-white transition-all hover:bg-[#006C4A] active:scale-[0.97]"
        >
          <ArrowUp className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function PublicLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div
      id="top"
      className="flex min-h-screen flex-col overflow-x-clip bg-[#F8FAFC] text-[#101D3D] antialiased selection:bg-[#4F46E5] selection:text-white"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      <TopInfoBar />
      <PublicHeader />
      <main key={pathname} className="uc-public-page-enter flex-1">
        {children}
      </main>
      <PublicFooter />
      <FloatingQuickActions />
    </div>
  );
}
