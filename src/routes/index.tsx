import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Building2,
  ShieldCheck,
  Users,
  FileBarChart,
  Lock,
  IndianRupee,
  UserRound,
  Briefcase,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FadeIn, Stagger, StaggerItem } from "@/components/motion";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Co-operative Society Management System | Member & Staff Login" },
      {
        name: "description",
        content:
          "Sign in as a member to view savings, RD and loan repayment details, or as staff to manage members, loans, collections and reports.",
      },
      { property: "og:title", content: "Co-operative Society Management System" },
      {
        property: "og:description",
        content: "Separate member and staff sign-in for a mutually aided thrift and credit co-operative society.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/" }],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Users, title: "Member & KYC management", body: "Auto-numbered members, masked KYC identifiers, multiple nominees and full status lifecycle." },
  { icon: ShieldCheck, title: "Granular role permissions", body: "Seven default roles with a configurable module × action permission matrix enforced on the server." },
  { icon: Building2, title: "Society configuration", body: "Registration details, financial year, working days and configurable numbering series." },
  { icon: FileBarChart, title: "Reports & exports", body: "Filterable registers with print, PDF and Excel exports carrying society letterhead." },
  { icon: Lock, title: "Immutable audit trail", body: "Every sensitive action logs user, module, record, old and new values with timestamps." },
  { icon: IndianRupee, title: "Decimal-safe money", body: "All monetary values use exact decimal arithmetic — never floating point." },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4">
          <div className="grid size-9 place-items-center rounded-md overflow-hidden">
  <img
    src="/Cslogo.webp"
    alt="Logo"
    width={36}
    height={36}
    decoding="async"
    fetchPriority="high"
    className="size-full object-cover"
  />
</div>
          <span className="font-semibold">Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.</span>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-12 md:py-20">
        <FadeIn>
          <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-accent">
            Mutually Aided Thrift &amp; Credit Co-operative Society
          </p>
          <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl md:text-5xl">
            Run your society like a bank — with the controls auditors expect
          </h1>
          <p className="mt-5 max-w-2xl text-muted-foreground">
            Members and staff have their own secure entrance. Choose how you would like to sign in.
          </p>
        </FadeIn>

        <Stagger className="mt-10 grid gap-5 md:grid-cols-2">
          <StaggerItem>
            <LoginCard
              icon={UserRound}
              title="Member Login"
              description="Access your personal savings, RD and loan information."
              to="/member/login"
              cta="Member Login"
              accent
            />
          </StaggerItem>
          <StaggerItem>
            <LoginCard
              icon={Briefcase}
              title="Staff Login"
              description="Access administration, members, loans, collections and reports."
              to="/auth"
              cta="Staff Login"
            />
          </StaggerItem>
        </Stagger>
      </section>

      <section className="border-t bg-card">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-16 sm:grid-cols-2 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-lg border p-5 transition-shadow hover:shadow-md">
              <f.icon className="mb-3 size-5 text-accent" />
              <h2 className="font-medium">{f.title}</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t bg-card/50">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
            <p className="text-sm text-muted-foreground">
              {new Date().getFullYear()} unitycredit.in. All Rights Reserved.
            </p>
            
            <div className="flex items-center gap-6">
              <Link
                to="/privacy-policy"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                Privacy Policy
              </Link>
              <span className="text-muted-foreground/30">|</span>
              <Link
                to="/contact"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground hover:underline"
              >
                Contact Us
              </Link>
            </div>
          </div>
          
          <div className="mt-4 border-t pt-4 text-center">
            <p className="text-xs text-muted-foreground/70">
              Designed &amp; Developed by <span className="font-medium text-muted-foreground">DigitalCrowdTech</span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LoginCard({
  icon: Icon,
  title,
  description,
  to,
  cta,
  accent = false,
}: {
  icon: typeof UserRound;
  title: string;
  description: string;
  to: string;
  cta: string;
  accent?: boolean;
}) {
  return (
    <Link
      to={to}
      className={
        accent
          ? "group flex h-full flex-col rounded-xl border-2 border-primary/30 bg-primary/5 p-6 transition-all hover:-translate-y-1 hover:border-primary hover:shadow-lg"
          : "group flex h-full flex-col rounded-xl border-2 bg-card p-6 transition-all hover:-translate-y-1 hover:border-foreground/30 hover:shadow-lg"
      }
    >
      <span
        className={
          accent
            ? "grid size-11 place-items-center rounded-lg bg-primary text-primary-foreground"
            : "grid size-11 place-items-center rounded-lg bg-muted text-foreground"
        }
      >
        <Icon className="size-5" />
      </span>
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      <p className="mt-1.5 flex-1 text-sm text-muted-foreground">{description}</p>
      <Button asChild={false} variant={accent ? "default" : "outline"} className="mt-5 w-full sm:w-auto" tabIndex={-1}>
        <span className="inline-flex items-center">
          {cta}
          <ArrowRight className="ml-2 size-4 transition-transform group-hover:translate-x-1" />
        </span>
      </Button>
    </Link>
  );
}