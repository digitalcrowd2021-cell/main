import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { useSession } from "@/hooks/use-session";
import {
  getEmiRoundingAuditAdmin,
  getEmiRoundingSettingsAdmin,
  updateEmiRoundingSettingsAdmin,
} from "@/lib/emi-rounding.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings/emi-rounding")({
  head: () => ({
    meta: [
      { title: "EMI Rounding Settings | Unity Co-operative Society" },
      { name: "description", content: "Super Admin configuration for Ceiling EMI Round-Up and Round-Off accounting." },
    ],
  }),
  component: EmiRoundingSettingsPage,
});

function EmiRoundingSettingsPage() {
  const { roles } = useSession();
  const isSuperAdmin = roles.includes("super_admin");
  const queryClient = useQueryClient();

  const fetchSettings = useServerFn(getEmiRoundingSettingsAdmin);
  const saveSettings = useServerFn(updateEmiRoundingSettingsAdmin);
  const fetchAudit = useServerFn(getEmiRoundingAuditAdmin);

  const settingsQuery = useQuery({
    queryKey: ["emi-rounding-settings-admin"],
    queryFn: () => fetchSettings({}),
    enabled: isSuperAdmin,
  });

  const auditQuery = useQuery({
    queryKey: ["emi-rounding-settings-audit"],
    queryFn: () => fetchAudit({}),
    enabled: isSuperAdmin,
  });

  const [enabled, setEnabled] = useState(false);
  const [scope, setScope] = useState<"global" | "selected_products">("global");
  const [productIds, setProductIds] = useState<string[]>([]);
  const [accountCode, setAccountCode] = useState("4400");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [treatment, setTreatment] = useState<"adjust_final_installment" | "recognize_gain">("adjust_final_installment");

  useEffect(() => {
    const s = settingsQuery.data?.settings;
    if (!s) return;
    setEnabled(Boolean(s.enabled));
    setScope(s.scope || "global");
    setProductIds(Array.isArray(s.product_ids) ? s.product_ids : []);
    setAccountCode(s.round_off_account_code || "4400");
    setEffectiveDate(s.effective_date || "");
    setTreatment(s.treatment || "adjust_final_installment");
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      saveSettings({
        data: {
          enabled,
          scope,
          product_ids: productIds,
          round_off_account_code: accountCode,
          effective_date: effectiveDate || null,
          treatment,
        },
      }),
    onSuccess: async () => {
      toast.success("EMI Rounding settings saved");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["emi-rounding-settings-admin"] }),
        queryClient.invalidateQueries({ queryKey: ["emi-rounding-settings-audit"] }),
      ]);
    },
    onError: (err: Error) => toast.error(err.message || "Failed to save EMI rounding settings"),
  });

  if (!isSuperAdmin) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
          <ShieldAlert className="size-8 text-destructive" />
          <p className="text-base font-semibold">Super Admin Access Required</p>
          <p className="text-sm text-muted-foreground">
            Only Super Admin can configure EMI Rounding and accounting treatment.
          </p>
        </CardContent>
      </Card>
    );
  }

  const incomeHeads = settingsQuery.data?.income_heads ?? [];
  const products = settingsQuery.data?.products ?? [];

  const toggleProduct = (id: string) => {
    setProductIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loan Settings — EMI Rounding"
        description="Configure Ceiling EMI Round-Up rules for newly approved loans. Existing approved/disbursed loans remain untouched."
        actions={
          <Button
            type="button"
            size="sm"
            disabled={saveMutation.isPending || settingsQuery.isLoading}
            onClick={() => saveMutation.mutate()}
          >
            <Save className="mr-1.5 size-4" />
            {saveMutation.isPending ? "Saving…" : "Save Configuration"}
          </Button>
        }
      />

      {settingsQuery.isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Policy & Scope</CardTitle>
              <CardDescription>
                Ceiling rounding rounds fractional EMIs upwards to the next whole rupee (e.g., ₹121.01 → ₹122). Whole rupees are unchanged.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <label className="flex items-center justify-between rounded-md border px-3 py-2.5">
                <div>
                  <p className="font-medium">Enable EMI Round-Up</p>
                  <p className="text-xs text-muted-foreground">Keep disabled until management and accounting approval is recorded.</p>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>

              <div>
                <Label>Rounding Method</Label>
                <Input value="Always Round Up (Ceiling to Next Whole Rupee)" readOnly className="mt-1 bg-muted" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label>Application Scope</Label>
                  <select
                    className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as "global" | "selected_products")}
                  >
                    <option value="global">Global (All Loan Products)</option>
                    <option value="selected_products">Selected Loan Products</option>
                  </select>
                </div>

                <div>
                  <Label>Effective Date (New Approvals)</Label>
                  <Input
                    type="date"
                    className="mt-1"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                  />
                </div>
              </div>

              {scope === "selected_products" && (
                <div className="space-y-2 rounded-md border p-3">
                  <Label>Select Loan Products</Label>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {products.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={productIds.includes(p.id)}
                          onChange={() => toggleProduct(p.id)}
                          className="accent-primary"
                        />
                        <span>{p.name} ({p.code}) — {p.repayment_frequency}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Accounting Treatment</CardTitle>
              <CardDescription>
                Choose how rounding differences are treated in schedules, collections, and Profit &amp; Loss.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2">
                <Label>Round-Off Treatment</Label>
                <label className="flex items-start gap-2.5 rounded-md border p-3">
                  <input
                    type="radio"
                    name="treatment"
                    value="adjust_final_installment"
                    checked={treatment === "adjust_final_installment"}
                    onChange={() => setTreatment("adjust_final_installment")}
                    className="mt-1 accent-primary"
                  />
                  <div>
                    <p className="font-medium">Adjust Final Installment (Preserve Contractual Total)</p>
                    <p className="text-xs text-muted-foreground">
                      Recommended default: reduces the final installment so total repayment equals the exact contractual principal + interest. No extra round-off income is recognized.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-md border p-3">
                  <input
                    type="radio"
                    name="treatment"
                    value="recognize_gain"
                    checked={treatment === "recognize_gain"}
                    onChange={() => setTreatment("recognize_gain")}
                    className="mt-1 accent-primary"
                  />
                  <div>
                    <p className="font-medium">Recognize Difference as Round-Off Gain (Other Income)</p>
                    <p className="text-xs text-muted-foreground">
                      Every installment is rounded up and the collected difference is credited to the Round-Off Gain income head upon actual collection.
                    </p>
                  </div>
                </label>
              </div>

              <div>
                <Label>Round-Off Accounting Head</Label>
                <select
                  className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={accountCode}
                  onChange={(e) => setAccountCode(e.target.value)}
                >
                  {incomeHeads.map((h) => (
                    <option key={h.id} value={h.code}>
                      {h.code} — {h.name}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configuration Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {(auditQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No EMI rounding configuration changes recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(auditQuery.data ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded border px-3 py-2">
                  <span>{a.description}</span>
                  <span className="text-muted-foreground">
                    {a.actor_name || "Super Admin"} • {formatDateTime(a.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
