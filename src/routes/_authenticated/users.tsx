import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useState } from "react";
import {
  listUsers,
  listRolesAndPermissions,
  setUserRole,
  setUserActive,
  createStaffUser,
  resetStaffPassword,
} from "@/lib/rbac.functions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({
    meta: [
      { title: "Staff Users | Co-operative Society Management System" },
      { name: "description", content: "Manage staff accounts and assign society roles." },
      { property: "og:title", content: "Staff Users" },
      { property: "og:description", content: "Manage staff accounts and assign society roles." },
    ],
  }),
  component: () => (
    <PermissionGate module="users" action="view">
      <UsersPage />
    </PermissionGate>
  ),
});

function UsersPage() {
  const queryClient = useQueryClient();
  const fetchUsers = useServerFn(listUsers);
  const fetchRoles = useServerFn(listRolesAndPermissions);
  const assign = useServerFn(setUserRole);
  const activate = useServerFn(setUserActive);

  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/rbac/users") : fetchUsers()),
  });
  const rbac = useQuery({
    queryKey: ["rbac"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/rbac/roles-permissions") : fetchRoles()),
  });

  if (users.isLoading || rbac.isLoading) return <Skeleton className="h-96 w-full" />;

  const roles = rbac.data?.roles ?? [];
  const userRoles = users.data?.userRoles ?? [];

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["users"] });
    await queryClient.invalidateQueries({ queryKey: ["session"] });
  }

  return (
    <>
      <PageHeader
        title="Staff users"
        description="Create staff accounts, assign roles and control access to the console."
        actions={<CreateStaffDialog roles={roles} onCreated={refresh} />}
      />
      <Card>
        <CardContent className="space-y-4 p-4">
          {(users.data?.profiles ?? []).map((p: any) => {
            const assigned = userRoles.filter((r: any) => r.user_id === p.id).map((r: any) => r.role_code);
            return (
              <div key={p.id} className="rounded-md border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{p.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.email} · last login {formatDateTime(p.last_login_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={p.is_active ? "outline" : "destructive"}>
                      {p.is_active ? "Active" : "Disabled"}
                    </Badge>
                    <Switch
                      checked={p.is_active}
                      onCheckedChange={async (checked) => {
                        try {
                          await activate({ data: { userId: p.id, isActive: checked } });
                          await refresh();
                          toast.success("Account updated");
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : "Update failed");
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {roles.map((r: any) => {
                    const has = assigned.includes(r.code);
                    return (
                      <Button
                        key={r.code}
                        size="sm"
                        variant={has ? "default" : "outline"}
                        onClick={async () => {
                          try {
                            await assign({ data: { userId: p.id, roleCode: r.code, assigned: !has } });
                            await refresh();
                            toast.success(`${r.name} ${has ? "removed" : "assigned"}`);
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Not permitted");
                          }
                        }}
                      >
                        {r.name}
                      </Button>
                    );
                  })}
                </div>
                <div className="mt-3">
                  <ResetPasswordDialog userId={p.id} name={p.full_name} />
                </div>
              </div>
            );
          })}
          {(users.data?.profiles ?? []).length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No staff accounts yet — use “Add staff account”.
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function CreateStaffDialog({ roles, onCreated }: { roles: any[]; onCreated: () => Promise<void> }) {
  const create = useServerFn(createStaffUser);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role_code: "",
  });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    if (!form.role_code) { toast.error("Choose a role"); return; }
    if (form.password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setBusy(true);
    try {
      await create({
        data: {
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          role_code: form.role_code,
        },
      });
      toast.success("Staff account created");
      setForm({ full_name: "", email: "", phone: "", password: "", role_code: "" });
      setOpen(false);
      await onCreated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the account");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Add staff account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New staff account</DialogTitle>
          <DialogDescription>
            The staff member signs in with this email and password, then sets their own password.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="staff-name">Full name</Label>
            <Input id="staff-name" value={form.full_name} onChange={set("full_name")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="staff-email">Email (login ID)</Label>
            <Input id="staff-email" type="email" value={form.email} onChange={set("email")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="staff-phone">Mobile (optional)</Label>
            <Input id="staff-phone" value={form.phone} onChange={set("phone")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="staff-password">Temporary password</Label>
            <Input id="staff-password" type="text" value={form.password} onChange={set("password")} />
          </div>
          <div className="grid gap-1.5">
            <Label>Role</Label>
            <Select value={form.role_code} onValueChange={(v) => setForm((f) => ({ ...f, role_code: v }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r: any) => (
                  <SelectItem key={r.code} value={r.code}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Creating…" : "Create account"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ userId, name }: { userId: string; name: string }) {
  const reset = useServerFn(resetStaffPassword);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Reset password
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>Set a temporary password for {name}.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor={`pwd-${userId}`}>New password</Label>
          <Input id={`pwd-${userId}`} value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <DialogFooter>
          <Button
            disabled={busy}
            onClick={async () => {
              if (password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
              setBusy(true);
              try {
                await reset({ data: { userId, password } });
                toast.success("Password reset");
                setPassword("");
                setOpen(false);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Reset failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Saving…" : "Reset password"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
