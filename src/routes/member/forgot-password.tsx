import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { memberForgotPassword } from "@/lib/member-api";

export const Route = createFileRoute("/member/forgot-password")({
  head: () => ({
    meta: [
      { title: "Forgot Password | Co-operative Society Member Portal" },
      {
        name: "description",
        content:
          "Request a password reset from the society office using your registered mobile number and member number.",
      },
      { property: "og:title", content: "Forgot Password | Member Portal" },
      { property: "og:description", content: "Staff-verified password reset for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  const [mobile, setMobile] = useState("");
  const [memberNumber, setMemberNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await memberForgotPassword(mobile.trim(), memberNumber.trim());
      setSent(res.message);
      toast.success("Request sent to the society office");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the request");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100dvh] w-full bg-[#F4F7FC] pb-10">
      <div className="bg-gradient-to-br from-[#0B1C4D] via-[#13296B] to-[#1E3A8A] px-4 pb-20 pt-8 text-white">
        <div className="mx-auto max-w-md">
          <div className="flex items-center gap-2.5">
            <div className="grid size-10 place-items-center rounded-xl bg-white p-1.5 shadow-sm">
              <img src="/Cslogo.webp" alt="Unity Credit Logo" className="size-full object-contain" />
            </div>
            <p className="text-xs font-medium text-blue-100">Unity Mutually Aided Thrift &amp; Credit</p>
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Forgot password</h1>
          <p className="mt-1 text-xs text-blue-100/90">
            Passwords are reset by society staff after verifying your identity — no OTP is sent.
          </p>
        </div>
      </div>

      <div className="mx-auto -mt-12 w-full max-w-md px-4">
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-[0_10px_30px_-10px_rgba(15,35,95,0.14)]">
          <CardHeader className="p-5 pb-3">
            <CardTitle className="text-base font-bold text-[#0F2357]">Request password reset</CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Enter your registered mobile number and member number.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 pt-2">
            {sent ? (
              <div className="space-y-4">
                <p className="rounded-xl bg-[#EEF3FF] p-4 text-sm text-[#0F2357]">{sent}</p>
                <Button asChild className="h-11 w-full rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] font-semibold text-white">
                  <Link to="/member/login">Back to sign in</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="mobile" className="text-xs font-semibold text-[#0F2357]">Registered mobile number</Label>
                  <Input
                    id="mobile"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10-digit mobile number"
                    className="h-11 rounded-xl border-[#DCE4F2] bg-[#F8FAFF]"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="memberNumber" className="text-xs font-semibold text-[#0F2357]">Member number</Label>
                  <Input
                    id="memberNumber"
                    placeholder="e.g. MEM-000001"
                    className="h-11 rounded-xl border-[#DCE4F2] bg-[#F8FAFF]"
                    value={memberNumber}
                    onChange={(e) => setMemberNumber(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  className="h-11 w-full rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] font-semibold text-white"
                  disabled={busy}
                >
                  {busy ? "Sending…" : "Send reset request"}
                </Button>
                <p className="text-center text-xs">
                  <Link to="/member/login" className="font-medium text-[#1D4ED8] hover:underline">
                    Back to sign in
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
