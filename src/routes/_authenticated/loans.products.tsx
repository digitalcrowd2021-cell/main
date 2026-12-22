import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { listLoanProducts, saveLoanProduct, type LoanProductValues } from "@/lib/loans.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { formatCurrency, formatLoanTenure } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/loans/products")({
  head: () => ({
    meta: [
      { title: "Loan Products | Co-operative Society Management System" },
      { name: "description", content: "Configure loan schemes: interest method, rate, ceiling amount and tenure." },
      { property: "og:title", content: "Loan Product Configuration" },
      { property: "og:description", content: "Flat and reducing-balance loan schemes for the society." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <ProductsPage />
    </PermissionGate>
  ),
});

type Product = {
  id: string;
  code: string;
  name: string;
  interest_method: string;
  interest_rate: number;
  max_amount: number | null;
  tenure_months: number | null;
  tenure_days: number | null;
  max_tenure_months: number | null;
  max_tenure_days: number | null;
  repayment_frequency?: string | null;
  is_active: boolean;
};

const EMPTY: LoanProductValues = {
  code: "",
  name: "",
  interest_method: "reducing",
  interest_rate: 12,
  max_amount: 100000,
  tenure_months: 12,
  tenure_days: 0,
  max_tenure_months: 36,
  max_tenure_days: 0,
  repayment_frequency: "monthly",
  is_active: true,
};

function ProductsPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{ id?: string; values: LoanProductValues } | null>(null);

  const fetchProducts = useServerFn(listLoanProducts);
  const save = useServerFn(saveLoanProduct);

  const { data } = useQuery({
    queryKey: ["loan-products"],
    queryFn: () => (typeof window !== "undefined" ? api.post("/loans/products/list", {}) : fetchProducts({})),
  });
  const products = (data ?? []) as unknown as Product[];

  const mutation = useMutation({
    mutationFn: () =>
      save({ data: editing?.id ? { id: editing.id, values: editing.values } : { values: editing!.values } }),
    onSuccess: () => {
      toast.success("Loan product saved");
      queryClient.invalidateQueries({ queryKey: ["loan-products"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title="Loan Products"
        description="Schemes drive the interest method and the generated instalment schedule."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/loans">
                <ArrowLeft className="mr-1.5 size-4" /> Applications
              </Link>
            </Button>
            <Button onClick={() => setEditing({ values: { ...EMPTY } })}>
              <Plus className="mr-1.5 size-4" /> New product
            </Button>
          </>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {products.map((p) => (
          <Card key={p.id} className="transition hover:shadow-md">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{p.name}</CardTitle>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.code}</p>
                </div>
                <Badge variant="outline" className={p.is_active ? "border-success/30 bg-success/10 text-success" : ""}>
                  {p.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label="Interest" value={`${p.interest_rate}% p.a. (${p.interest_method === "flat" ? "Flat Interest" : "Reducing Balance"})`} />
              <Row label="Default tenure" value={formatLoanTenure(p.tenure_months, p.tenure_days)} />
              <Row label="Max amount" value={p.max_amount ? formatCurrency(p.max_amount) : "No ceiling"} />
              <Row label="Max tenure" value={formatLoanTenure(p.max_tenure_months, p.max_tenure_days)} />
              <Button
                variant="outline"
                size="sm"
                className="mt-2 w-full"
                onClick={() =>
                  setEditing({
                    id: p.id,
                    values: {
                      code: p.code,
                      name: p.name,
                      interest_method: p.interest_method as "flat",
                      interest_rate: p.interest_rate,
                      max_amount: p.max_amount ?? undefined,
                      tenure_months: p.tenure_months ?? undefined,
                      tenure_days: p.tenure_days ?? 0,
                      max_tenure_months: p.max_tenure_months ?? undefined,
                      max_tenure_days: p.max_tenure_days ?? undefined,
                      repayment_frequency: (p.repayment_frequency as "daily" | "weekly" | "monthly") ?? "monthly",
                      is_active: p.is_active,
                    },
                  })
                }
              >
                <Pencil className="mr-1.5 size-3.5" /> Edit
              </Button>
            </CardContent>
          </Card>
        ))}
        {products.length === 0 && (
          <Card className="md:col-span-2 xl:col-span-3">
            <CardContent className="p-10 text-center text-muted-foreground">
              No loan products configured yet.
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit loan product" : "New loan product"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="mb-1.5 block">Code</Label>
                  <Input
                    value={editing.values.code}
                    onChange={(e) => setEditing({ ...editing, values: { ...editing.values, code: e.target.value } })}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Interest method</Label>
                  <Select
                    value={editing.values.interest_method}
                    onValueChange={(v) =>
                      setEditing({ ...editing, values: { ...editing.values, interest_method: v as "flat" } })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="reducing">Reducing Balance Interest</SelectItem>
                      <SelectItem value="flat">Flat Interest</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="mb-1.5 block">Product name</Label>
                <Input
                  value={editing.values.name}
                  onChange={(e) => setEditing({ ...editing, values: { ...editing.values, name: e.target.value } })}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="mb-1.5 block">Rate (%)</Label>
                  <Input
                    type="number"
                    step="0.25"
                    value={editing.values.interest_rate}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, interest_rate: Number(e.target.value) } })
                    }
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Max amount</Label>
                  <Input
                    type="number"
                    value={editing.values.max_amount ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, max_amount: e.target.value === "" ? undefined : Number(e.target.value) } })
                    }
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Default tenure (mo)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.values.tenure_months ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, tenure_months: e.target.value === "" ? undefined : Number(e.target.value) } })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="mb-1.5 block">Default tenure (days)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.values.tenure_days ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, tenure_days: e.target.value === "" ? 0 : Number(e.target.value) } })
                    }
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Max tenure (mo)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.values.max_tenure_months ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, max_tenure_months: e.target.value === "" ? undefined : Number(e.target.value) } })
                    }
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Max tenure (days)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editing.values.max_tenure_days ?? ""}
                    onChange={(e) =>
                      setEditing({ ...editing, values: { ...editing.values, max_tenure_days: e.target.value === "" ? undefined : Number(e.target.value) } })
                    }
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 text-sm">
                <Switch
                  checked={editing.values.is_active ?? true}
                  onCheckedChange={(v) => setEditing({ ...editing, values: { ...editing.values, is_active: v } })}
                />
                Active — available for new applications
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
              {mutation.isPending ? "Saving…" : "Save product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
