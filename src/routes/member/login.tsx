import { useEffect, useState, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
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
    <main className="min-h-[100dvh] w-full flex flex-col justify-center items-center bg-muted/40 px-4 py-4 sm:py-8">
      {/* Centered Container for Form & Ads */}
      <div className="w-full max-w-sm sm:max-w-md flex flex-col items-center justify-center space-y-4 sm:space-y-5 my-auto">
        {/* Header / Brand Logo */}
        <div className="text-center">
          <div className="mx-auto grid size-12 sm:size-14 place-items-center rounded-2xl bg-white p-1.5 shadow-xs border border-border/60">
            <img
              src="/Cslogo.webp"
              alt="Logo"
              width={56}
              height={56}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="size-full object-contain"
            />
          </div>
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            Unity Mutually Aided Thrift & Credit
          </p>
          <h1 className="mt-0.5 text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Member Login
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Sign in with your registered mobile number and password.
          </p>
        </div>

        {/* Login Card */}
        <Card className="w-full shadow-sm border-border/80">
          <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-3">
            <CardTitle className="text-sm sm:text-base font-semibold">Sign in</CardTitle>
            <CardDescription className="text-xs">
              Your registered mobile number is your login ID.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-1 sm:p-5 sm:pt-2">
            <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-3.5">
              <div className="space-y-1">
                <Label htmlFor="mobile" className="text-xs font-medium">Registered mobile number</Label>
                <Input
                  id="mobile"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Enter 10-digit mobile number"
                  autoComplete="username"
                  className="h-10 text-xs sm:text-sm"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="password" className="text-xs font-medium">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={show ? "text" : "password"}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="h-10 pr-10 text-xs sm:text-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
              <Button type="submit" className="h-10 w-full text-xs sm:text-sm font-semibold" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            <div className="mt-3 text-center text-xs">
              <Link to="/member/forgot-password" className="text-accent hover:underline">
                Forgot password?
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Promotional Carousel - Positioned naturally below card, no cutting of images */}
        <div className="w-full pt-1">
          <div className="mb-1.5 flex items-center justify-between px-1 text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
              <Sparkles className="size-3.5 text-primary" /> Member Benefits & Schemes
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => carouselApi?.scrollPrev()}
                aria-label="Previous Offer"
                className="rounded-full p-1 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <span className="text-[11px] font-mono">
                {currentSlide + 1} / {MEMBER_ADS.length}
              </span>
              <button
                type="button"
                onClick={() => carouselApi?.scrollNext()}
                aria-label="Next Offer"
                className="rounded-full p-1 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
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
                  <div className="group relative overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs transition-all hover:shadow-sm">
                    {/* Natural 16:9 aspect ratio so full graphic is visible without cutting */}
                    <div className="relative aspect-16/9 w-full overflow-hidden bg-slate-950">
                      <img
                        src={ad.image}
                        alt={ad.alt}
                        width={800}
                        height={450}
                        loading={idx === 0 ? "eager" : "lazy"}
                        decoding="async"
                        className="size-full object-contain sm:object-cover transition-transform duration-500 group-hover:scale-102"
                      />
                      {/* Badge Overlay */}
                      <div className="absolute top-2 left-2">
                        <span className="inline-flex items-center rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md border border-white/20 shadow-xs">
                          {ad.badge}
                        </span>
                      </div>
                    </div>

                    {/* Caption */}
                    <div className="px-3 py-2 bg-card flex items-center justify-between border-t border-border/50">
                      <h4 className="text-xs font-semibold text-foreground truncate">
                        {ad.title}
                      </h4>
                    </div>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
          </Carousel>

          {/* Carousel indicator dots */}
          <div className="mt-2 flex justify-center items-center gap-1.5">
            {MEMBER_ADS.map((_, index) => (
              <button
                key={index}
                onClick={() => carouselApi?.scrollTo(index)}
                aria-label={`Go to slide ${index + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  currentSlide === index
                    ? "w-5 bg-primary"
                    : "w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/50"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
