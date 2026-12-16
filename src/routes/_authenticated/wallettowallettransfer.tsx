import { createFileRoute } from "@tanstack/react-router";
import { AccountingWalletPage } from "./accounting.wallet";

export const Route = createFileRoute("/_authenticated/wallettowallettransfer")({
  head: () => ({
    meta: [{ title: "Wallet Transfers | Co-operative Society Management System" }],
  }),
  component: AccountingWalletPage,
});
