import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { z } from "zod";

import { consumeSessionExpiredNotice, isSignedIn, isSignupOpen, signIn, signUp } from "@/lib/api";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
  redirect: z.string().optional(),
  expired: z.union([z.string(), z.number(), z.boolean()]).transform((v) => String(v)).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Staff Sign In | Co-operative Society Management System" },
      {
        name: "description",
        content: "Secure staff sign-in for the co-operative society management console.",
      },
      { property: "og:title", content: "Staff Sign In | Unity Mutually Aided Thrift & Credit Co-operative Society Ltd." },
      { property: "og:description", content: "Sign in to manage members, deposits and loans." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://unitycredit.in/auth" }],
  }),
  component: AuthPage,
});

function safePath(value: string | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const target = safePath(search.redirect);

  useEffect(() => {
    if (isSignedIn()) {
      navigate({ to: target, replace: true });
      return;
    }
    if (consumeSessionExpiredNotice("staff") || search.expired === "1") {
      toast.error("Your session has expired. Please log in again.");
    }
    isSignupOpen().then(setSignupOpen);
  }, [navigate, target, search.expired]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const session =
        mode === "signup"
          ? await signUp(fullName, email, password)
          : await signIn(email, password);
      if (mode === "signin" && session.society !== undefined) {
        queryClient.setQueryData(["session"], {
          userId: session.user.id,
          profile: session.user,
          roles: session.roles,
          permissions: session.permissions,
          society: session.society ?? null,
        });
      } else {
        queryClient.removeQueries({ queryKey: ["session"] });
      }
      toast.success("Signed in");
      navigate({ to: target, replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Link to="/" className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-md overflow-hidden">
  <img
    src="/Cslogo.webp"
    alt="Logo"
    width={28}
    height={28}
    decoding="async"
    className="size-7 object-contain"
  />
</div>  
          <span className="font-semibold">Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.</span>
        </Link>
        <div>
          <h2 className="max-w-sm text-3xl font-semibold leading-snug">
            Member records, deposits and loans — under one audited roof.
          </h2>
          <p className="mt-4 max-w-sm text-sm text-sidebar-foreground/70">
            Role-based access, masked KYC identifiers and an immutable audit trail protect every action
            your staff performs.
          </p>
        </div>
        <p className="text-xs text-sidebar-foreground/50">
          Access is restricted to authorised society staff.
        </p>
      </div>

      <div className="flex items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <h1 className="text-inherit font-inherit">{mode === "signin" ? "Staff sign in" : "Create the first account"}</h1>
            </CardTitle>
            <CardDescription>
              {mode === "signin"
                ? "Use your society email and password."
                : "The first account created becomes the Super Admin."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">Full name</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    autoComplete="name"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
              </Button>
            </form>

            {signupOpen ? (
              <p className="mt-5 text-center text-sm text-muted-foreground">
                {mode === "signin" ? "No account yet?" : "Already registered?"}{" "}
                <button
                  className="font-medium text-accent hover:underline"
                  onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                >
                  {mode === "signin" ? "Create the first account" : "Sign in"}
                </button>
              </p>
            ) : (
              <p className="mt-5 text-center text-xs text-muted-foreground">
                Staff accounts are created by an administrator under Settings → Staff. Forgot your
                password? Ask an administrator to reset it.
              </p>
            )}
            <p className="mt-4 text-center text-sm">
              <Link to="/member/login" className="text-accent hover:underline">
                Member portal sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
