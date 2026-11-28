import { createFileRoute, Link } from "@tanstack/react-router";
import { 
  Shield, 
  Info, 
  Database, 
  Eye, 
  CreditCard, 
  FileX, 
  Share2, 
  Lock, 
  Clock, 
  UserCheck, 
  RefreshCw, 
  Mail,
  Phone,
  Globe,
  Building2
} from "lucide-react";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({
    meta: [
      {
        title: "Privacy Policy | Unity Mutually Aided Thrift & Credit Co-operative Society Ltd",
      },
      {
        name: "description",
        content:
          "Privacy Policy for the Unity Mutually Aided Thrift & Credit Co-operative Society Ltd member application.",
      },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/privacy-policy" }],
  }),
  component: PrivacyPolicy,
});

function PrivacyPolicy() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/30">
        <div className="mx-auto max-w-4xl px-4 py-5">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            ← Back to Home
          </Link>

          <div className="mt-4 flex items-start gap-4">
            <div className="rounded-lg bg-primary/10 p-3">
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Privacy Policy</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Last Updated: September 4, 2026
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="space-y-8">
          {/* Introduction Card */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Building2 className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  Unity Mutually Aided Thrift & Credit Co-operative Society Ltd
                </h2>
                <p className="text-muted-foreground">
                  Unity Mutually Aided Thrift & Credit Co-operative Society Ltd
                  ("Society", "we", "our", or "us") respects the privacy of its
                  members and is committed to protecting information provided
                  through our website and mobile application.
                </p>
                <p className="mt-3 text-muted-foreground">
                  This Privacy Policy explains how we collect, use, protect, and
                  handle information when registered members use our application.
                </p>
              </div>
            </div>
          </section>

          {/* About Our Application */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Info className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  1. About Our Application
                </h2>
                <p className="text-muted-foreground">
                  The Unity Mutually Aided Thrift & Credit Co-operative Society
                  Ltd application is designed for registered members of the
                  Society.
                </p>
                <p className="mt-3 text-muted-foreground">
                  The application primarily allows members to securely view their
                  existing Society-related information, including:
                </p>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[
                    "Member profile and membership details",
                    "Savings and thrift account information",
                    "Deposit information",
                    "Loan account information",
                    "Outstanding loan balance",
                    "EMI and repayment information",
                    "Transaction and account history",
                    "Account statements",
                    "Society notices and updates",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Information We May Process */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Database className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  2. Information We May Process
                </h2>
                <p className="text-muted-foreground">
                  Depending on the features used, the application may process:
                </p>
                <ul className="mt-3 space-y-2">
                  {[
                    "Member name and membership number",
                    "Contact and membership information",
                    "Savings, deposit and share information",
                    "Loan account and repayment information",
                    "Transaction and statement information",
                    "Login and authentication information",
                    "Application and device technical information",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* How We Use Information */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Eye className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  3. How We Use Information
                </h2>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {[
                    "Authenticate registered members",
                    "Provide access to member account information",
                    "Display Society records to authorized members",
                    "Maintain accurate member records",
                    "Provide account statements and financial information",
                    "Protect accounts against unauthorized access",
                    "Troubleshoot technical problems",
                    "Maintain and improve the application",
                    "Provide important Society notices and updates",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Two Column Layout for Related Sections */}
          <div className="grid gap-6 md:grid-cols-2">
            {/* No Online Payments */}
            <section className="rounded-lg border bg-card p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <CreditCard className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
                <div>
                  <h2 className="mb-3 text-xl font-semibold">
                    4. No Online Payments
                  </h2>
                  <p className="text-muted-foreground">
                    The application currently does not provide online payment,
                    digital wallet, money transfer, or wire-transfer functionality.
                    Members cannot make payments or transfer money through the
                    application.
                  </p>
                </div>
              </div>
            </section>

            {/* No Online Loan Applications */}
            <section className="rounded-lg border bg-card p-6 shadow-sm">
              <div className="flex items-start gap-3">
                <FileX className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
                <div>
                  <h2 className="mb-3 text-xl font-semibold">
                    5. No Online Loan Applications
                  </h2>
                  <p className="text-muted-foreground">
                    The application currently does not allow members to apply for a
                    new loan through the application. Existing loan-related
                    information may be displayed to an authorized member for
                    informational purposes.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Sharing of Information */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Share2 className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  6. Sharing of Information
                </h2>
                <p className="text-muted-foreground">
                  We do not sell members' personal or financial information.
                  Member information may be accessed by authorized Society
                  personnel where necessary for legitimate Society operations.
                </p>
                <p className="mt-3 text-muted-foreground">
                  Information may also be disclosed when required by applicable
                  law, regulation, legal process, court order, or a lawful request
                  from a competent authority.
                </p>
              </div>
            </div>
          </section>

          {/* Data Security */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  7. Data Security
                </h2>
                <p className="text-muted-foreground">
                  We take reasonable technical and organizational measures to
                  protect member information against unauthorized access,
                  alteration, disclosure, misuse, or destruction.
                </p>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[
                    "Secure authentication",
                    "Access controls",
                    "Password protection",
                    "Encryption where appropriate",
                    "Server and application security",
                    "Security monitoring and logging",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Data Retention */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  8. Data Retention
                </h2>
                <p className="text-muted-foreground">
                  Member information may be retained for as long as reasonably
                  necessary to provide Society services, maintain accurate
                  records, comply with applicable legal requirements, resolve
                  disputes, and protect the legitimate interests of the Society.
                </p>
              </div>
            </div>
          </section>

          {/* Member Responsibilities */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <UserCheck className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  9. Member Responsibilities
                </h2>
                <p className="text-muted-foreground">
                  Members are responsible for keeping their login credentials
                  confidential. Members should not share their password or
                  authentication information with other persons.
                </p>
                <p className="mt-3 text-muted-foreground">
                  If a member believes that their account has been accessed
                  without authorization, they should contact the Society promptly.
                </p>
              </div>
            </div>
          </section>

          {/* Changes to This Privacy Policy */}
          <section className="rounded-lg border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <RefreshCw className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div>
                <h2 className="mb-3 text-xl font-semibold">
                  10. Changes to This Privacy Policy
                </h2>
                <p className="text-muted-foreground">
                  We may update this Privacy Policy from time to time to reflect
                  changes in our application, services, legal requirements, or
                  privacy practices. Updated versions will be published on this
                  page with a revised "Last Updated" date.
                </p>
              </div>
            </div>
          </section>

          {/* Contact Us Section */}
          <section className="rounded-lg border-2 border-primary/20 bg-primary/5 p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 text-primary flex-shrink-0" />
              <div className="w-full">
                <h2 className="mb-3 text-xl font-semibold">
                  11. Contact Us
                </h2>
                <p className="font-medium text-foreground">
                  Unity Mutually Aided Thrift & Credit Co-operative Society Ltd
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <a
                      href="https://www.unitycredit.in"
                      className="text-sm text-primary hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      www.unitycredit.in
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <a
                      href="mailto:unitycredit2026@gmail.com"
                      className="text-sm text-primary hover:underline"
                    >
                      unitycredit2026@gmail.com
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a
                      href="tel:+91 94407 77484"
                      className="text-sm text-primary hover:underline"
                    >
                      +91 94407 77484
                    </a>
                  </div>
                </div>

                <p className="mt-4 text-sm text-muted-foreground">
                  For privacy-related questions or requests, please contact the
                  Society through its official contact details.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t bg-card/50">
        <div className="mx-auto max-w-4xl px-4 py-8">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
            <p className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} unitycredit.in. All Rights Reserved.
            </p>
            
            <div className="flex items-center gap-4">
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