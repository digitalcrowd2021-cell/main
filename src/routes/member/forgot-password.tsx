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
    <main className="grid min-h-screen place-items-center bg-muted/40 p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 className="text-inherit font-inherit">Forgot password</h1>
          </CardTitle>
          <CardDescription>
            Passwords are reset by society staff after they verify your identity — no OTP is sent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="space-y-4">
              <p className="rounded-md bg-muted p-4 text-sm">{sent}</p>
              <Button asChild className="w-full">
                <Link to="/member/login">Back to sign in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="mobile">Registered mobile number</Label>
                <Input
                  id="mobile"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="memberNumber">Member number</Label>
                <Input
                  id="memberNumber"
                  value={memberNumber}
                  onChange={(e) => setMemberNumber(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Sending…" : "Send reset request"}
              </Button>
              <p className="text-center text-sm">
                <Link to="/member/login" className="text-muted-foreground hover:underline">
                  Back to sign in
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
