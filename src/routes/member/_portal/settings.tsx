import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, LogOut } from "lucide-react";
import { memberTransferApi } from "@/lib/fund-transfers.functions";
import { MpinDialog, type MpinDialogMode } from "@/components/member/mpin-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { memberChangePassword } from "@/lib/member-api";
import { useMemberSignOut } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Member Portal" },
      { name: "description", content: "Change your member portal password and sign out securely." },
      { property: "og:title", content: "Settings | Member Portal" },
      { property: "og:description", content: "Manage your member portal password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberSettings,
});

function MemberSettings() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mpinOpen, setMpinOpen] = useState(false);
  const [mpinMode, setMpinMode] = useState<MpinDialogMode>("setup");
  const queryClient = useQueryClient();
  const mpinStatus = useQuery({ queryKey: ["member-mpin-status"], queryFn: memberTransferApi.mpinStatus });
  const signOut = useMemberSignOut();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await memberChangePassword(current, next);
      toast.success("Password updated");
      setCurrent("");
      setNext("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold sm:text-2xl">Settings</h1>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Change password</CardTitle>
          <CardDescription>Choose a password of at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="max-w-sm space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cur">Current password</Label>
              <Input
                id="cur"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new">New password</Label>
              <div className="relative">
                <Input
                  id="new"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                  required
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground"
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" disabled={busy || next.length < 8}>
              {busy ? "Saving…" : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Fund Transfer 6-Digit MPIN</CardTitle>
          <CardDescription>
            Independent 6-digit MPIN used to authorize member-to-member fund transfers.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {mpinStatus.data?.is_set ? (
            <>
              <Button variant="outline" onClick={() => { setMpinMode("change"); setMpinOpen(true); }}>
                <KeyRound className="mr-1.5 size-4" /> Change MPIN
              </Button>
              <Button variant="ghost" onClick={() => { setMpinMode("reset"); setMpinOpen(true); }}>
                Forgot / Reset MPIN
              </Button>
            </>
          ) : (
            <Button onClick={() => { setMpinMode("setup"); setMpinOpen(true); }}>
              <KeyRound className="mr-1.5 size-4" /> Set Up 6-Digit MPIN
            </Button>
          )}
        </CardContent>
      </Card>

      <MpinDialog
        open={mpinOpen}
        onOpenChange={setMpinOpen}
        mode={mpinMode}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["member-mpin-status"] })}
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Session</CardTitle>
          <CardDescription>Signing out clears your session on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline">
                <LogOut className="mr-2 size-4" /> Sign out
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out of the member portal?</AlertDialogTitle>
                <AlertDialogDescription>
                  You will need your mobile number and password to sign in again.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => void signOut()}>Sign out</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
