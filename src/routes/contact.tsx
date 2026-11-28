import { createFileRoute, Link } from "@tanstack/react-router";
import { 
  MapPin, 
  Mail, 
  Phone, 
  Globe, 
  Clock, 
  Zap, 
  MessageSquare,
  Users,
  HandCoins,
  Laptop,
  Clock8
} from "lucide-react";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      {
        title: "Contact Us | Unity Mutually Aided Thrift & Credit Co-operative Society Ltd",
      },
      {
        name: "description",
        content:
          "Get in touch with Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. Find our contact details, location, and office hours.",
      },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/contact" }],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto max-w-4xl px-4 py-5">
          <Link
            to="/"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back to Home
          </Link>

          <h1 className="mt-4 text-3xl font-bold">Contact Us</h1>

          <p className="mt-2 text-sm text-muted-foreground">
            We're here to help and answer any questions you may have
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="grid gap-8 md:grid-cols-2">
          {/* Contact Information Card */}
          <div className="space-y-6">
            <div className="rounded-lg border bg-card p-6">
              <h2 className="mb-4 text-xl font-semibold">Get in Touch</h2>
              
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 text-muted-foreground flex-shrink-0" />
                  <div>
                    <p className="font-medium">Address</p>
                    <p className="text-sm text-muted-foreground">
                      Unity Mutually Aided Thrift & Credit<br />
                      Co-operative Society Ltd
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 text-muted-foreground flex-shrink-0" />
                  <div>
                    <p className="font-medium">Email</p>
                    <a 
                      href="mailto:unitycredit2026@gmail.com" 
                      className="text-sm text-primary hover:underline"
                    >
                      unitycredit2026@gmail.com
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 text-muted-foreground flex-shrink-0" />
                  <div>
                    <p className="font-medium">Phone</p>
                    <a 
                      href="tel:+91 94407 77484" 
                      className="text-sm text-primary hover:underline"
                    >
                      +91 94407 77484
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Globe className="mt-0.5 h-5 w-5 text-muted-foreground flex-shrink-0" />
                  <div>
                    <p className="font-medium">Website</p>
                    <a
                      href="https://www.unitycredit.in"
                      className="text-sm text-primary hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      www.unitycredit.in
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Office Hours Card */}
            <div className="rounded-lg border bg-card p-6">
              <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold">
                <Clock className="h-5 w-5 text-muted-foreground" />
                Office Hours
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between border-b pb-2">
                  <span className="text-muted-foreground">Monday - Friday</span>
                  <span className="font-medium">9:00 AM - 6:00 PM</span>
                </div>
                <div className="flex justify-between border-b pb-2">
                  <span className="text-muted-foreground">Saturday</span>
                  <span className="font-medium">9:00 AM - 2:00 PM</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Sunday</span>
                  <span className="font-medium text-muted-foreground">Closed</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Support / FAQ Card */}
          <div className="space-y-6">
            <div className="rounded-lg border bg-card p-6">
              <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold">
                <MessageSquare className="h-5 w-5 text-muted-foreground" />
                Quick Support
              </h2>
              <p className="mb-4 text-sm text-muted-foreground">
                For immediate assistance, please reach out to us through any of the following channels:
              </p>
              
              <div className="space-y-3">
                <div className="rounded-md bg-muted/50 p-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm font-medium">Member Support</p>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    For account-related queries and member services
                  </p>
                </div>
                
                <div className="rounded-md bg-muted/50 p-3">
                  <div className="flex items-center gap-2">
                    <HandCoins className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm font-medium">Loan Assistance</p>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    For questions about loans, EMIs, and repayments
                  </p>
                </div>
                
                <div className="rounded-md bg-muted/50 p-3">
                  <div className="flex items-center gap-2">
                    <Laptop className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm font-medium">Technical Support</p>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    For app-related issues and technical assistance
                  </p>
                </div>
              </div>
            </div>

            {/* Emergency / Urgent Contact */}
            <div className="rounded-lg border border-yellow-200 bg-yellow-50/50 p-6 dark:border-yellow-800 dark:bg-yellow-950/20">
              <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold">
                <Zap className="h-5 w-5 text-yellow-600 dark:text-yellow-500" />
                Urgent Assistance
              </h2>
              <p className="text-sm text-muted-foreground">
                For urgent matters, please contact us directly by phone during office hours.
              </p>
              <p className="mt-2 text-sm font-medium">
                Phone: <a href="tel:+91 94407 77484" className="text-primary hover:underline">+91 94407 77484</a>
              </p>
            </div>
          </div>
        </div>

        {/* Response Time Notice */}
        <div className="mt-10 rounded-lg border bg-muted/30 p-6 text-center">
          <div className="flex items-center justify-center gap-2">
            <Clock8 className="h-5 w-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Response Time:</span> We aim to respond to all inquiries within 24-48 hours during business days.
            </p>
          </div>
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