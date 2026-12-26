import { createFileRoute } from "@tanstack/react-router";
import { AccountingWalletPage } from "@/components/wallet/accounting-wallet-page";

export const Route = createFileRoute("/_authenticated/accounting/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet & Cash/Bank Summary | Co-operative Society Management System" },
      {
        name: "description",
        content:
          "Life-to-date available balances for Cash in Hand and Bank Accounts, daily credit/expenditure breakdown, and real-time ledger entries.",
      },
      { property: "og:title", content: "Accounting Wallet" },
      {
        property: "og:description",
        content: "Track available liquid balances and today's cash and bank movements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountingWalletPage,
});
