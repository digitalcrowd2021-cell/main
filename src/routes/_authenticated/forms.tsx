import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { downloadMembershipFormPdf, printMembershipForm } from "@/lib/membership-form-print";

export const Route = createFileRoute("/_authenticated/forms")({
  head: () => ({
    meta: [
      { title: "Application Forms | Co-operative Society Management System" },
      {
        name: "description",
        content: "Print and download official society application forms.",
      },
    ],
  }),
  component: ApplicationFormsPage,
});

type FormItem = {
  id: string;
  name: string;
  description: string;
  onPrint: () => void;
  onDownload: () => Promise<void>;
};

const FORMS: FormItem[] = [
  {
    id: "membership",
    name: "Membership Application Form",
    description: "2-page A4 form with Membership Application & General Terms & Conditions",
    onPrint: () => printMembershipForm(),
    onDownload: () => downloadMembershipFormPdf(),
  },
];

function ApplicationFormsPage() {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function handleDownload(form: FormItem) {
    setDownloadingId(form.id);
    try {
      await form.onDownload();
      toast.success(`${form.name} downloaded`);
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
        description="Download or print official society application forms."
      />

      <div className="grid gap-3">
        {FORMS.map((form) => (
          <Card key={form.id}>
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-md border bg-muted/40 p-2 text-primary">
                  <FileText className="size-5" />
                </div>
                <div>
                  <div className="font-medium">{form.name}</div>
                  <p className="text-sm text-muted-foreground">{form.description}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button variant="outline" size="sm" onClick={form.onPrint}>
                  <Printer className="mr-2 size-4" />
                  Print
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleDownload(form)}
                  disabled={downloadingId === form.id}
                >
                  <Download className="mr-2 size-4" />
                  {downloadingId === form.id ? "Downloading..." : "Download"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
