import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileText, Landmark, Printer, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  downloadSocietyFormPdf,
  printSocietyForm,
  type SocietyFormId,
} from "@/lib/membership-form-print";

export const Route = createFileRoute("/_authenticated/forms")({
  head: () => ({
    meta: [
      { title: "Application Forms | Co-operative Society Management System" },
      {
        name: "description",
        content: "Print or download official blank forms for walk-in applicants and society records.",
      },
    ],
  }),
  component: ApplicationFormsPage,
});

const FORMS: Array<{
  id: SocietyFormId;
  title: string;
  description: string;
  icon: typeof FileText;
}> = [
  {
    id: "membership",
    title: "Membership Application Form (2 Pages)",
    description:
      "Complete member admission form with passport photo box, personal & KYC details, nominee details, membership fee (₹100/-), share application, introducer, declaration, office use block, and Page 2 General Terms & Conditions.",
    icon: UserPlus,
  },
  {
    id: "loan",
    title: "Loan Application Form",
    description:
      "Printable loan application form with borrower, product, requested amount, tenure, purpose, guarantor details, declaration, and office sanction/disbursement section.",
    icon: Landmark,
  },
  {
    id: "deposit",
    title: "Savings / Deposit Opening Form",
    description:
      "Account opening form for Savings (SB), Daily Deposit (DD), Fixed Deposit (FD), and Recurring Deposit (RD) with nominee and payment mode fields.",
    icon: FileText,
  },
];

function ApplicationFormsPage() {
  const [downloadingId, setDownloadingId] = useState<SocietyFormId | null>(null);

  async function handleDownload(id: SocietyFormId, title: string) {
    setDownloadingId(id);
    try {
      await downloadSocietyFormPdf(id);
      toast.success(`${title} downloaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Application Forms"
        description="Print or download official blank forms for walk-in applicants and society records."
      />

      <div className="grid gap-5 md:grid-cols-3">
        {FORMS.map((form) => {
          const Icon = form.icon;
          const isDownloading = downloadingId === form.id;
          return (
            <Card key={form.id} className="flex flex-col">
              <CardContent className="flex flex-1 flex-col p-6">
                <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-muted text-primary">
                  <Icon className="size-5" />
                </div>

                <h2 className="text-base font-semibold leading-snug">{form.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {form.description}
                </p>

                <div className="mt-auto space-y-2.5 pt-6">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => printSocietyForm(form.id)}
                  >
                    <Printer className="mr-2 size-4" />
                    Print
                  </Button>
                  <Button
                    className="w-full"
                    onClick={() => handleDownload(form.id, form.title)}
                    disabled={isDownloading}
                  >
                    <Download className="mr-2 size-4" />
                    {isDownloading ? "Downloading..." : "Download PDF"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
