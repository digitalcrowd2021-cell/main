import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { useState } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { listRolesAndPermissions, toggleRolePermission } from "@/lib/rbac.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { PERMISSION_ACTIONS, PERMISSION_MODULES } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/roles")({
  head: () => ({
    meta: [
      { title: "Roles & Permissions | Co-operative Society Management System" },
      { name: "description", content: "Configure the module and action permission matrix for each role." },
      { property: "og:title", content: "Roles & Permissions" },
      { property: "og:description", content: "Configure the permission matrix for each society role." },
    ],
  }),
  component: () => (
    <PermissionGate module="roles" action="view">
      <RolesPage />
    </PermissionGate>
  ),
});

function RolesPage() {
  const queryClient = useQueryClient();
  const fetchRbac = useServerFn(listRolesAndPermissions);
  const toggle = useServerFn(toggleRolePermission);
  const { data, isLoading } = useQuery({
    queryKey: ["rbac"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/rbac/roles-permissions") : fetchRbac()),
  });
  const [role, setRole] = useState<string | null>(null);

  if (isLoading || !data) return <Skeleton className="h-96 w-full" />;

  const roles = data.roles;
  const activeRole = role ?? roles.find((r: any) => r.code !== "super_admin")?.code ?? roles[0]?.code ?? "";
  const permissionId = (module: string, action: string) =>
    data.permissions.find((p: any) => p.module === module && p.action === action)?.id;
  const granted = new Set(
    data.rolePermissions.filter((rp: any) => rp.role_code === activeRole).map((rp: any) => rp.permission_id),
  );
  const isSuper = activeRole === "super_admin";

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description="Every action is checked on the server — the matrix below is the single source of truth."
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {roles.map((r: any) => (
          <Button key={r.code} size="sm" variant={activeRole === r.code ? "default" : "outline"} onClick={() => setRole(r.code)}>
            {r.name}
          </Button>
        ))}
      </div>

      {isSuper && (
        <p className="mb-3 rounded-md bg-muted p-3 text-sm text-muted-foreground">
          Super Admin always has every permission and cannot be modified.
        </p>
      )}

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Module</th>
                {PERMISSION_ACTIONS.map((a) => (
                  <th key={a} className="px-2 py-3 text-center">{a}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_MODULES.map((m) => (
                <tr key={m.key} className="border-t">
                  <td className="px-4 py-2 font-medium">{m.label}</td>
                  {PERMISSION_ACTIONS.map((a) => {
                    const id = permissionId(m.key, a);
                    const on = isSuper || (id ? granted.has(id) : false);
                    return (
                      <td key={a} className="px-2 py-2 text-center">
                        <button
                          disabled={!id || isSuper}
                          onClick={async () => {
                            if (!id) return;
                            try {
                              await toggle({ data: { roleCode: activeRole, permissionId: id, allowed: !on } });
                              await queryClient.invalidateQueries({ queryKey: ["rbac"] });
                              await queryClient.invalidateQueries({ queryKey: ["session"] });
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Not permitted");
                            }
                          }}
                          className={`grid size-6 place-items-center rounded border transition-colors ${
                            on ? "border-success bg-success/15 text-success" : "border-border text-transparent hover:border-accent"
                          } ${!id || isSuper ? "cursor-not-allowed opacity-70" : ""}`}
                          aria-label={`${m.label} ${a}`}
                        >
                          <Check className="size-3.5" />
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}
