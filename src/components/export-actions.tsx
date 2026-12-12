import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileText, Printer, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { logClientAudit } from "@/lib/audit.functions";
import { downloadTablePdf, exportToCsv, exportToPdf, type ExportColumn, type ReportMeta } from "@/lib/export";

/**
 * RBAC-enforced export/print buttons.
 * Excel needs `<module>:export`, print/PDF needs `<module>:print`.
 * Every download is written to the audit trail.
 */
export function ExportActions<T>({
  module = "reports",
  reportTitle,
  fileName,
  range,
  columns,
  rows,
  disabled,
}: {
  module?: string;
  reportTitle: string;
  fileName: string;
  range?: string;
  columns: ExportColumn<T>[];
  rows: T[];
  disabled?: boolean;
}) {
  const { session, can } = useSession();
  const log = useServerFn(logClientAudit);
  const [busy, setBusy] = useState(false);

  const canExport = can(module, "export");
  const canPrint = can(module, "print");
  const meta: ReportMeta = {
    societyName: session?.society?.name ?? "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
    reportTitle,
    range,
    generatedBy: session?.profile?.full_name ?? undefined,
  };

  async function record(kind: "export" | "print") {
    try {
      await log({
        data: {
          action: kind,
          module,
          description: `${kind === "export" ? "Exported" : "Printed"} ${reportTitle}${range ? ` (${range})` : ""} — ${rows.length} records`,
        },
      });
    } catch {
      /* audit logging must never block a download */
    }
  }

  if (!canExport && !canPrint) {
    return (
      <Button variant="outline" disabled title="Your role cannot download this report">
        <Lock className="mr-1.5 size-4" /> Downloads restricted
      </Button>
    );
  }

  const empty = disabled || rows.length === 0;

  return (
    <>
      {canExport && (
        <Button
          variant="outline"
          disabled={empty || busy}
          onClick={async () => {
            setBusy(true);
            exportToCsv(fileName, columns, rows);
            await record("export");
            setBusy(false);
            toast.success("Excel/CSV downloaded");
          }}
        >
          <Download className="mr-1.5 size-4" /> Excel/CSV
        </Button>
      )}
      {canPrint && (
        <>
          <Button
            variant="outline"
            disabled={empty || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await downloadTablePdf(fileName, meta, columns, rows);
                await record("export");
                toast.success("PDF downloaded");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
              } finally {
                setBusy(false);
              }
            }}
          >
            <FileText className="mr-1.5 size-4" /> Download PDF
          </Button>
          <Button
            variant="outline"
            disabled={empty || busy}
            onClick={async () => {
              setBusy(true);
              exportToPdf(meta, columns, rows);
              await record("print");
              setBusy(false);
            }}
          >
            <Printer className="mr-1.5 size-4" /> Print
          </Button>
        </>
      )}
    </>
  );
}
