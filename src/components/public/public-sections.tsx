import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  Phone,
  Star,
  UserCheck,
} from "lucide-react";
import { API_BASE_URL } from "@/lib/api-transport";
import { OFFICIAL_SOCIETY } from "./site-data";

export function Reveal({
  children,
  delayMs = 0,
  className = "",
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -40px 0px", threshold: 0.05 },
    );
    observer.observe(el);
    const fallback = window.setTimeout(() => setVisible(true), 800);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div
      ref={ref}
      data-visible={visible ? "true" : "false"}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`uc-public-reveal ${className}`}
    >
      {children}
    </div>
  );
}

function resolveDefaultHeroImage(badge: string, title: string): { src: string; alt: string } {
  const key = `${badge} ${title}`.toLowerCase();
  if (key.includes("about") || key.includes("institutional")) {
    return { src: "/hero/hero-about.webp", alt: "Unity Co-operative Society building and leadership in Adilabad" };
  }
  if (key.includes("saving")) {
    return { src: "/hero/hero-savings.webp", alt: "Family planning household savings with Unity passbook" };
  }
  if (key.includes("fixed")) {
    return { src: "/hero/hero-fd.webp", alt: "Senior members reviewing their Fixed Deposit certificate" };
  }
  if (key.includes("recurring")) {
    return { src: "/hero/hero-rd.webp", alt: "Members learning disciplined monthly Recurring Deposit planning" };
  }
  if (key.includes("daily")) {
    return { src: "/hero/hero-dd.webp", alt: "Celebrating disciplined daily savers and community members" };
  }
  if (key.includes("loan") || key.includes("credit") || key.includes("business")) {
    return { src: "/hero/hero-loans.webp", alt: "Local artisan and small business supported by Unity Credit" };
  }
  if (key.includes("member")) {
    return { src: "/hero/hero-membership.webp", alt: "Unity Co-operative Society member general body gathering" };
  }
  if (key.includes("contact") || key.includes("visit") || key.includes("office")) {
    return { src: "/hero/hero-contact.webp", alt: "Unity Co-operative Society head office member service counter" };
  }
  return {
    src: "/hero/hero-governance.webp",
    alt: "Unity Co-operative Society governance and compliance review",
  };
}

export function PageBanner({
  badge,
  title,
  description,
  ctaLabel,
  ctaHref,
  image,
  imageAlt,
}: {
  badge: string;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
  image?: string;
  imageAlt?: string;
}) {
  const fallback = resolveDefaultHeroImage(badge, title);
  const heroSrc = image || fallback.src;
  const heroAlt = imageAlt || fallback.alt;

  return (
    <section className="relative flex min-h-[440px] items-center overflow-hidden bg-[#101D3D] px-4 py-10 text-white sm:h-[460px] sm:px-6 lg:h-[480px] lg:py-12">
      {/* Right-aligned / Full-bleed Hero Photograph */}
      <img
        src={heroSrc}
        alt={heroAlt}
        loading="eager"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center sm:object-[70%_center]"
      />
      {/* Seamless Left-to-Right Navy Gradient Fade */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#101D3D]/95 via-[#101D3D]/85 to-[#101D3D]/55 lg:bg-gradient-to-r lg:from-[#101D3D] lg:via-[#101D3D]/90 lg:via-45% lg:to-[#101D3D]/25"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1320px] lg:px-6">
        <div className="flex max-w-2xl flex-col gap-3">
          <div className="uc-public-hero-fade flex items-center gap-2 text-xs font-medium text-white/75">
            <a href="/" className="transition-colors hover:text-white">Home</a>
            <span aria-hidden="true">›</span>
            <span className="text-white">{title}</span>
          </div>
          <span className="uc-public-hero-fade text-xs font-semibold uppercase tracking-widest text-[#BEFFDC]">
            {badge}
          </span>
          <h1
            className="uc-public-hero-fade uc-public-hero-delay-1 text-balance text-[clamp(1.875rem,4vw,3.1rem)] font-extrabold leading-[1.12] tracking-tight text-white"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            {title}
          </h1>
          <p className="uc-public-hero-fade uc-public-hero-delay-2 max-w-xl text-pretty text-[15px] leading-[24px] text-[#DBE1FF] sm:text-[17px] sm:leading-[26px]">
            {description}
          </p>
          {ctaLabel && ctaHref && (
            <div className="uc-public-hero-fade uc-public-hero-delay-3 pt-2">
              <a
                href={ctaHref}
                className="group inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#4F46E5] px-6 py-3 text-[15px] font-semibold text-white transition-all hover:bg-[#006C4A] active:scale-[0.98]"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ProductDetailGrid({
  benefits,
  features,
  eligibility,
  documents,
}: {
  benefits: string[];
  features: string[];
  eligibility: string[];
  documents: string[];
}) {
  return (
    <section className="bg-[#F6F7FB] px-4 py-12 sm:px-6">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-6 md:grid-cols-2">
        <article className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
          <h2
            className="text-2xl font-bold text-[#19274E]"
            style={{ fontFamily: "'Mulish', sans-serif" }}
          >
            Product Benefits
          </h2>
          <ul className="flex flex-col gap-3 text-[15px] leading-[23px] text-[#464555]">
            {benefits.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-[#006C4A]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
          <h2
            className="text-2xl font-bold text-[#19274E]"
            style={{ fontFamily: "'Mulish', sans-serif" }}
          >
            Key Features
          </h2>
          <ul className="flex flex-col gap-3 text-[15px] leading-[23px] text-[#464555]">
            {features.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Star className="mt-0.5 size-4.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
          <h2
            className="text-2xl font-bold text-[#19274E]"
            style={{ fontFamily: "'Mulish', sans-serif" }}
          >
            Eligibility
          </h2>
          <ul className="flex flex-col gap-2.5 text-[15px] leading-[23px] text-[#464555]">
            {eligibility.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <UserCheck className="mt-0.5 size-4.5 shrink-0 text-[#4F46E5]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>

        <article className="flex flex-col gap-4 rounded-2xl border border-[#E3E0F4] bg-white p-6 shadow-xs">
          <h2
            className="text-2xl font-bold text-[#19274E]"
            style={{ fontFamily: "'Mulish', sans-serif" }}
          >
            Required Documents
          </h2>
          <ul className="flex flex-col gap-2.5 text-[15px] leading-[23px] text-[#464555]">
            {documents.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <FileText className="mt-0.5 size-4.5 shrink-0 text-[#006C4A]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  );
}

export function FaqAccordion({
  items,
}: {
  items: { question: string; answer: string; defaultOpen?: boolean }[];
}) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((item) => (
        <details
          key={item.question}
          open={item.defaultOpen}
          className="uc-public-faq group rounded-xl border border-[#E3E0F4] bg-white p-5 transition-shadow hover:shadow-xs"
        >
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-[#19274E]">
            <span>{item.question}</span>
            <ChevronDown
              className="size-5 shrink-0 text-[#4F46E5] transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="uc-public-faq-body">
            <div className="uc-public-faq-inner">
              <div className="mt-3 border-t border-[#E3E0F4] pt-3">
                <p className="text-[15px] leading-[23px] text-[#464555]">{item.answer}</p>
              </div>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}

export function ContactTeamBanner() {
  return (
    <section className="bg-[#4F46E5] px-4 py-12 text-white sm:px-6">
      <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-6 md:flex-row md:items-center">
        <div className="flex flex-col gap-2">
          <h2
            className="text-2xl font-bold text-white"
            style={{ fontFamily: "'Mulish', sans-serif" }}
          >
            Contact Our Team in Adilabad
          </h2>
          <p className="max-w-2xl text-[17px] leading-[26px] text-[#E2DFFF]">
            Have questions about membership, deposits, or small business credit? Speak directly with our team.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <a
            href={OFFICIAL_SOCIETY.mobileHref}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-white px-5 py-3 text-[15px] font-semibold text-[#19274E] transition-all hover:bg-[#E2DFFF] active:scale-[0.98]"
          >
            <Phone className="size-4" aria-hidden="true" />
            <span>{OFFICIAL_SOCIETY.mobile}</span>
          </a>
          <Link
            to="/contact-us"
            className="group inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#19274E] px-5 py-3 text-[15px] font-semibold text-white transition-all hover:bg-[#006C4A] active:scale-[0.98]"
          >
            <span>Send an Enquiry</span>
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export type EnquiryType =
  | "membership"
  | "savings"
  | "fixed_deposit"
  | "recurring_deposit"
  | "daily_deposit"
  | "contact";

export function EnquiryForm({
  id,
  enquiryType,
  title,
  subtitle,
  submitLabel,
  serviceOptions,
  showExtendedFields = false,
  noteText,
  extraContent,
}: {
  id?: string;
  enquiryType: EnquiryType;
  title: string;
  subtitle: string;
  submitLabel: string;
  serviceOptions?: string[];
  showExtendedFields?: boolean;
  noteText?: string;
  extraContent?: ReactNode;
}) {
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [occupation, setOccupation] = useState("");
  const [interestedService, setInterestedService] = useState(serviceOptions?.[0] ?? "");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/public/enquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enquiry_type: enquiryType,
          full_name: fullName,
          mobile,
          email: email || undefined,
          city: city || undefined,
          occupation: occupation || undefined,
          interested_service: interestedService || undefined,
          message: message || undefined,
          website: website || undefined,
          privacy_consent: consent,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || "Unable to submit enquiry. Please check your details.");
      }
      setSuccessMsg(
        json?.message ||
          "Thank you for contacting Unity Credit Society. Your enquiry has been submitted successfully. Our team will contact you shortly.",
      );
      setFullName("");
      setMobile("");
      setEmail("");
      setCity("");
      setOccupation("");
      setMessage("");
      setWebsite("");
      setConsent(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to submit enquiry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section id={id} className="border-t border-[#E3E0F4] bg-white px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-3xl rounded-2xl border border-[#E3E0F4] bg-[#F6F7FB] p-6 shadow-xs sm:p-8">
        <h2
          className="mb-2 text-2xl font-bold text-[#19274E]"
          style={{ fontFamily: "'Mulish', sans-serif" }}
        >
          {title}
        </h2>
        <p className="mb-6 text-[15px] leading-[23px] text-[#464555]">{subtitle}</p>
        {extraContent}
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[#19274E]">Full Name *</span>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-[#19274E]">Mobile Number *</span>
            <input
              type="tel"
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 94407 77484"
              className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
            />
          </label>

          {showExtendedFields && (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[#19274E]">Email Address (Optional)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[#19274E]">City / Locality *</span>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bokkalguda, Adilabad"
                  className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] font-semibold text-[#19274E]">Occupation (Optional)</span>
                <input
                  type="text"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="e.g. Trader, Tailor, Salaried"
                  className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
                />
              </label>
            </>
          )}

          {serviceOptions && serviceOptions.length > 0 && (
            <label className={`flex flex-col gap-1.5 ${showExtendedFields ? "" : "sm:col-span-2"}`}>
              <span className="text-[13px] font-semibold text-[#19274E]">Interested Service</span>
              <select
                value={interestedService}
                onChange={(e) => setInterestedService(e.target.value)}
                className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
              >
                {serviceOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-[13px] font-semibold text-[#19274E]">Message (Optional)</span>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Do not enter Aadhaar, PAN, or sensitive KYC numbers here."
              className="w-full rounded-lg border border-[#C7C4D8] bg-white px-3.5 py-2.5 text-[15px] text-[#19274E] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#E2DFFF]"
            />
          </label>

          <label className="flex items-start gap-2.5 sm:col-span-2">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[#C7C4D8] text-[#4F46E5] focus:ring-[#4F46E5]"
            />
            <span className="text-[13px] leading-5 text-[#464555]">
              I consent to Unity Mutually Aided Thrift &amp; Credit Co-operative Society Ltd. contacting me regarding this enquiry in accordance with the{" "}
              <Link to="/privacy-policy" className="font-semibold text-[#4F46E5] underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4F46E5] px-6 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#19274E] disabled:opacity-60"
            >
              {submitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              <span>{submitting ? "Submitting..." : submitLabel}</span>
            </button>
            {noteText && <span className="text-[13px] text-[#464555]">{noteText}</span>}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-[#BA1A1A]/30 bg-[#BA1A1A]/10 p-4 text-[14px] text-[#BA1A1A] sm:col-span-2"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-lg bg-[#BEFFDC] p-4 text-[15px] text-[#002114] sm:col-span-2"
            >
              {successMsg}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
