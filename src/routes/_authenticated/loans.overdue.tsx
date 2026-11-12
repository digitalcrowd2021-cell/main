import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "@/components/app-shell";
import { LoanReports } from "./reports.loans";

export const Route = createFileRoute("/_authenticated/loans/overdue")({
  head: () => ({
    meta: [
      { title: "Overdue & Defaulters | Co-operative Society Management System" },
      { name: "description", content: "Loan overdue aging and defaulters list for credit control." },
      { property: "og:title", content: "Overdue & Defaulters" },
      { property: "og:description", content: "Loan overdue aging and defaulters list." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <LoanReports exportModule="loans" />
    </PermissionGate>
  ),
});
