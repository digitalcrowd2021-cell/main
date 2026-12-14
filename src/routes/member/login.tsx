import { useEffect, useState, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Autoplay from "embla-carousel-autoplay";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { FadeIn } from "@/components/motion";
import { consumeSessionExpiredNotice } from "@/lib/api";
import { isMemberSignedIn, memberLogin } from "@/lib/member-api";

export const Route = createFileRoute("/member/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    expired: typeof search.expired === "string" ? search.expired : undefined,
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Member Login | Co-operative Society Portal" },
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
    image: "/ads/unity-banner-safe-1.webp",
    alt: "100% Safe & Secure Cooperative Society",
    badge: "100% Safe & Secure",
  },
  {
    id: "ad-safe-2",
    title: "Every Saving Builds Your Future Building Wealth Through Unity",
    image: "/ads/unity-banner-safe-2.webp",
    alt: "Maximum Safety and High Returns on Deposits",
    badge: "",
  },
  {
    id: "ad-safe-3",
    title: "Trusted Member Loans with Fast Disbursal",
    image: "/ads/unity-banner-safe-3.webp",
    alt: "Trusted Loans and Fast Disbursal",
    badge: "Zero Hidden Charges",
  },
  {
    id: "ad-safe-4",
    title: "24/7 Secure & Encrypted Member Portal",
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
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);

  // Auto-scroll comfortably every 6 seconds so user has plenty of time to view
  const autoplayPlugin = useRef(
    Autoplay({ delay: 6000, stopOnInteraction: false, stopOnMouseEnter: true })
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await memberLogin(mobile.trim(), password);
      toast.success("Welcome back");
      navigate({ to: target, replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100dvh] w-full bg-[#F4F7FC] pb-10">
      {/* Deep Navy Hero Header matching reference */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0B1C4D] via-[#13296B] to-[#1E3A8A] px-4 pb-20 pt-7 text-white sm:pt-10">
        <div className="pointer-events-none absolute -right-12 -top-12 size-48 rounded-full bg-white/5" />
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="grid size-10 place-items-center rounded-xl bg-white p-1.5 shadow-sm">
                <img
                  src="/Cslogo.webp"
                  alt="Unity Credit Logo"
                  width={40}
                  height={40}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="size-full object-contain"
                />
              </div>
              <p className="text-xs font-medium text-blue-100 sm:text-sm">
                Unity Mutually Aided Thrift &amp; Credit
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 shadow-xs">
              <ShieldCheck className="size-3.5" /> Secure
            </span>
          </div>

          <div className="mt-5 text-center">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Member Login</h1>
            <p className="mt-1 text-xs leading-relaxed text-blue-100/90 sm:text-sm">
              Sign in with your registered mobile number and password.
            </p>
          </div>
        </div>
      </div>

      {/* Overlapping Sign-In Card & Carousel */}
      <div className="mx-auto -mt-12 w-full max-w-md space-y-5 px-4">
        <Card className="w-full rounded-2xl border border-[#E5ECF6] bg-white shadow-[0_10px_30px_-10px_rgba(15,35,95,0.14)]">
          <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-3">
            <div>
              <CardTitle className="text-lg font-bold text-[#0F2357]">Sign in</CardTitle>
              <CardDescription className="mt-0.5 text-xs text-[#64748B]">
                Your registered mobile number is your login ID.
              </CardDescription>
            </div>
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#EEF3FF] text-[#1D4ED8]">
              <LogIn className="size-4.5" />
            </div>
          </CardHeader>
          <CardContent className="p-5 pt-2">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="mobile" className="text-xs font-semibold text-[#0F2357]">
                  Registered mobile number
                </Label>
                <div className="flex h-11 items-center overflow-hidden rounded-xl border border-[#DCE4F2] bg-[#F8FAFF] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15">
                  <span className="flex h-full items-center border-r border-[#DCE4F2] px-3 text-xs font-semibold text-[#475569]">
                    +91
                  </span>
                  <Input
                    id="mobile"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="Enter 10-digit mobile number"
                    autoComplete="username"
                    className="h-full border-0 bg-transparent px-3 text-sm text-[#0F2357] shadow-none focus-visible:ring-0"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-xs font-semibold text-[#0F2357]">
                    Password
                  </Label>
                  <Link to="/member/forgot-password" className="text-xs font-medium text-[#1D4ED8] hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative flex h-11 items-center overflow-hidden rounded-xl border border-[#DCE4F2] bg-[#F8FAFF] focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15">
                  <Lock className="ml-3 size-4 shrink-0 text-[#64748B]" />
                  <Input
                    id="password"
                    type={show ? "text" : "password"}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="h-full border-0 bg-transparent pl-2.5 pr-10 text-sm text-[#0F2357] shadow-none focus-visible:ring-0"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 grid w-10 place-items-center text-[#64748B] hover:text-[#0F2357]"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <Button
                type="submit"
                className="h-11 w-full rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] text-sm font-semibold text-white shadow-sm hover:from-[#0C3EB0] hover:to-[#4C1D95]"
                disabled={busy}
              >
                {busy ? "Signing in…" : (
                  <span className="inline-flex items-center gap-1.5">
                    Sign in <ArrowRight className="size-4" />
                  </span>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Promotional Carousel */}
        <div className="w-full pt-1">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#0F2357]">
              <span className="grid size-6 place-items-center rounded-lg bg-[#EEF3FF] text-[#1D4ED8]">
                <Sparkles className="size-3.5" />
              </span>
              Member Benefits &amp; Schemes
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => carouselApi?.scrollPrev()}
                aria-label="Previous Offer"
                className="grid size-7 place-items-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-2xs transition-colors hover:text-[#0F2357]"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
                {currentSlide + 1} / {MEMBER_ADS.length}
              </span>
              <button
                type="button"
                onClick={() => carouselApi?.scrollNext()}
                aria-label="Next Offer"
                className="grid size-7 place-items-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] shadow-2xs transition-colors hover:text-[#0F2357]"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>

          <Carousel
            setApi={setCarouselApi}
            plugins={[autoplayPlugin.current]}
            opts={{
              loop: true,
              align: "start",
            }}
            className="w-full"
          >
            <CarouselContent className="-ml-3">
              {MEMBER_ADS.map((ad, idx) => (
                <CarouselItem key={ad.id} className="pl-3 basis-full">
                  <div className="group relative overflow-hidden rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
                    <div className="relative aspect-16/9 w-full overflow-hidden bg-slate-900">
                      <img
                        src={ad.image}
                        alt={ad.alt}
                        width={800}
                        height={450}
                        loading={idx === 0 ? "eager" : "lazy"}
                        decoding="async"
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-102"
                      />
                      {ad.badge && (
                        <div className="absolute bottom-2.5 left-2.5">
                          <span className="inline-flex items-center rounded-full bg-emerald-100/95 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-900 shadow-xs">
                            {ad.badge}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5">
                      <h4 className="truncate text-xs font-semibold text-[#0F2357]">
                        {ad.title}
                      </h4>
                    </div>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>

          <div className="mt-2.5 flex items-center justify-center gap-1.5">
            {MEMBER_ADS.map((_, index) => (
              <button
                key={index}
                onClick={() => carouselApi?.scrollTo(index)}
                aria-label={`Go to slide ${index + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentSlide === index
                    ? "w-5 bg-[#1D4ED8]"
                    : "w-1.5 bg-[#CBD5E1] hover:bg-[#94A3B8]"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
