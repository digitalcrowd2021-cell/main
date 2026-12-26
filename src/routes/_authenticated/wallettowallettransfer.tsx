import { createFileRoute } from "@tanstack/react-router";
import { AccountingWalletPage } from "@/components/wallet/accounting-wallet-page";

export const Route = createFileRoute("/_authenticated/wallettowallettransfer")({
  head: () => ({
    meta: [{ title: "Wallet Transfers | Co-operative Society Management System" }],
  }),
  component: AccountingWalletPage,
});
