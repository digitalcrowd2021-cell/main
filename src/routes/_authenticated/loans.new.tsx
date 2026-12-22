import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createLoanApplication, listLoanProducts } from "@/lib/loans.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { MemberPicker } from "@/components/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { computeLoanMaturityDate, formatCurrency, formatDate, formatLoanTenure } from "@/lib/format";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { RELATIONSHIPS } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/loans/new")({
  head: () => ({
    meta: [
      { title: "New Loan Application | Co-operative Society Management System" },
      { name: "description", content: "Capture a loan request with guarantors and borrower document checklist." },
      { property: "og:title", content: "New Loan Application" },
      { property: "og:description", content: "Raise a member loan request for committee approval." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="create">
      <NewLoanPage />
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
  tenure_months?: number | null;
  tenure_days?: number | null;
  max_tenure_months: number | null;
  max_tenure_days?: number | null;
  repayment_frequency?: string | null;
  is_active: boolean;
};

type Guarantor = { member_id: string; full_name: string; relationship: string; mobile: string; address: string };
type Doc = { doc_type: string; party: "borrower" | "guarantor"; reference: string; is_received: boolean };

const DEFAULT_DOCS: Doc[] = [
  { doc_type: "Loan application form", party: "borrower", reference: "", is_received: true },
  { doc_type: "Aadhaar copy", party: "borrower", reference: "", is_received: false },
  { doc_type: "PAN copy", party: "borrower", reference: "", is_received: false },
  { doc_type: "Salary / income proof", party: "borrower", reference: "", is_received: false },
  { doc_type: "Promissory note", party: "borrower", reference: "", is_received: false },
  { doc_type: "Guarantor consent letter", party: "guarantor", reference: "", is_received: false },
];

function NewLoanPage() {
  const navigate = useNavigate();
  const fetchProducts = useServerFn(listLoanProducts);
  const create = useServerFn(createLoanApplication);

  const { data } = useQuery({
    queryKey: ["loan-products"],
    queryFn: () => (typeof window !== "undefined" ? api.post("/loans/products/list", {}) : fetchProducts({})),
  });
  const products = ((data ?? []) as unknown as Product[]).filter((p) => p.is_active);

  const [memberId, setMemberId] = useState("");
  const [productId, setProductId] = useState("");
  const [amount, setAmount] = useState("50000");
  const [tenure, setTenure] = useState("24");
  const [tenureDays, setTenureDays] = useState("0");
  const [interestMethod, setInterestMethod] = useState<"reducing" | "flat">("reducing");
  const [rate, setRate] = useState("");
  const [repaymentFrequency, setRepaymentFrequency] = useState<"daily" | "weekly" | "monthly">("monthly");
  const interestPeriod = "annual" as const;
  const [purpose, setPurpose] = useState("");
  const [appliedDate, setAppliedDate] = useState(new Date().toISOString().slice(0, 10));
  const [firstDue, setFirstDue] = useState("");
  const [guarantors, setGuarantors] = useState<Guarantor[]>([]);
  const [docs, setDocs] = useState<Doc[]>(DEFAULT_DOCS);

  const product = products.find((p) => p.id === productId);
  const effectiveRate = rate === "" ? (product?.interest_rate ?? 0) : Number(rate);
  const maturityPreview = computeLoanMaturityDate(appliedDate, Number(tenure || 0), Number(tenureDays || 0));

  const handleProductSelect = (id: string) => {
    setProductId(id);
    const chosen = products.find((p) => p.id === id);
    if (chosen) {
      if (chosen.tenure_months != null || (chosen.tenure_days ?? 0) > 0) {
        setTenure(String(chosen.tenure_months ?? 0));
        setTenureDays(String(chosen.tenure_days ?? 0));
      }
      setInterestMethod((chosen.interest_method === "flat" ? "flat" : "reducing"));
      if (chosen.repayment_frequency && ["daily", "weekly", "monthly"].includes(chosen.repayment_frequency)) {
        setRepaymentFrequency(chosen.repayment_frequency as "daily" | "weekly" | "monthly");
      }
    }
  };

  const mutation = useMutation({
    mutationFn: () =>
      create({
        data: {
          member_id: memberId,
          product_id: productId,
          requested_amount: Number(amount),
          tenure_months: Number(tenure || 0),
          tenure_days: Number(tenureDays || 0),
          interest_method: interestMethod,
          interest_rate: effectiveRate,
          repayment_frequency: repaymentFrequency,
          interest_period: interestPeriod,
          purpose,
          applied_date: appliedDate,
          first_due_date: firstDue,
          guarantors: guarantors.map((g) => ({
            member_id: g.member_id,
            full_name: g.full_name,
            relationship: g.relationship,
            mobile: g.mobile,
            address: g.address,
          })),
          documents: docs.map((d) => ({
            doc_type: d.doc_type,
            party: d.party,
            reference: d.reference,
            is_received: d.is_received,
          })),
        },
      }),
    onSuccess: (res) => {
      toast.success(`Application ${res.application_number} created`);
      navigate({ to: "/loans/$id", params: { id: res.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const overCeiling = product?.max_amount ? Number(amount) > Number(product.max_amount) : false;
  const overTenure = product?.max_tenure_months ? Number(tenure) > product.max_tenure_months : false;
  const overTenureDays = product?.max_tenure_days ? Number(tenureDays) > product.max_tenure_days : false;
  const zeroTenure = Number(tenure || 0) <= 0 && Number(tenureDays || 0) <= 0;

  return (
    <>
      <PageHeader
        title="New Loan Application"
        description="Capture the request, guarantors and the document checklist for committee review."
        actions={
          <Button variant="outline" asChild>
            <Link to="/loans">
              <ArrowLeft className="mr-1.5 size-4" /> Applications
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Borrower & scheme</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="mb-1.5 block">Member</Label>
                <MemberPicker value={memberId} onChange={(id) => setMemberId(id)} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label className="mb-1.5 block">Loan product</Label>
                  <Select value={productId} onValueChange={handleProductSelect}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select scheme" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.code} — {p.name} ({p.interest_rate}% {p.interest_method})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block">Requested amount</Label>
                  <Input type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  <AmountInWords value={amount} />
                  {overCeiling && (
                    <p className="mt-1 text-xs text-destructive">
                      Exceeds product ceiling of {formatCurrency(product!.max_amount!)}
                    </p>
                  )}
                </div>
                <div>
                  <Label className="mb-1.5 block">Tenure (months)</Label>
                  <Input type="number" min={0} value={tenure} onChange={(e) => setTenure(e.target.value)} />
                  {overTenure && (
                    <p className="mt-1 text-xs text-destructive">
                      Exceeds maximum tenure of {product!.max_tenure_months} months
                    </p>
                  )}
                </div>
                <div>
                  <Label className="mb-1.5 block">Tenure (days)</Label>
                  <Input type="number" min={0} value={tenureDays} onChange={(e) => setTenureDays(e.target.value)} />
                  {overTenureDays && (
                    <p className="mt-1 text-xs text-destructive">
                      Exceeds maximum tenure of {product!.max_tenure_days} days
                    </p>
                  )}
                  {zeroTenure && (
                    <p className="mt-1 text-xs text-destructive">Enter at least 1 month or 1 day.</p>
                  )}
                </div>
                <div>
                  <Label className="mb-1.5 block">Interest method</Label>
                  <select
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={interestMethod}
                    onChange={(e) => setInterestMethod(e.target.value as "reducing" | "flat")}
                  >
                    <option value="reducing">Reducing Balance Interest</option>
                    <option value="flat">Flat Interest</option>
                  </select>
                </div>
                <div>
                  <Label className="mb-1.5 block">Calculated maturity</Label>
                  <Input
                    value={
                      maturityPreview
                        ? `${formatDate(maturityPreview)} (${formatLoanTenure(Number(tenure || 0), Number(tenureDays || 0))})`
                        : "—"
                    }
                    readOnly
                    className="bg-muted/40"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Interest rate (%)</Label>
                  <Input
                    type="number"
                    step="0.25"
                    placeholder={product ? String(product.interest_rate) : "Product default"}
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">Repayment frequency</Label>
                  <select
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={repaymentFrequency}
                    onChange={(e) => setRepaymentFrequency(e.target.value as "daily" | "weekly" | "monthly")}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="daily">Daily</option>
                  </select>
                </div>
                <div>
                  <Label className="mb-1.5 block">Interest basis</Label>
                  <Input value="Annual (% p.a.)" readOnly className="bg-muted/40" />
                </div>
                <div>
                  <Label className="mb-1.5 block">Applied on</Label>
                  <Input type="date" value={appliedDate} onChange={(e) => setAppliedDate(e.target.value)} />
                </div>
                <div>
                  <Label className="mb-1.5 block">First instalment due</Label>
                  <Input type="date" value={firstDue} onChange={(e) => setFirstDue(e.target.value)} />
                </div>
              </div>
              <div>
                <Label className="mb-1.5 block">Purpose</Label>
                <Textarea rows={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Guarantors</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setGuarantors([
                    ...guarantors,
                    { member_id: "", full_name: "", relationship: "Other", mobile: "", address: "" },
                  ])
                }
              >
                <Plus className="mr-1.5 size-4" /> Add guarantor
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {guarantors.length === 0 && (
                <p className="text-sm text-muted-foreground">No guarantors added yet.</p>
              )}
              {guarantors.map((g, i) => (
                <div key={i} className="rounded-lg border p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-medium">Guarantor {i + 1}</p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setGuarantors(guarantors.filter((_, idx) => idx !== i))}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="mb-3">
                    <Label className="mb-1.5 block text-xs">Link a member (optional)</Label>
                    <MemberPicker
                      value={g.member_id}
                      placeholder="Search member to auto-fill"
                      onChange={(id, m) =>
                        setGuarantors(
                          guarantors.map((row, idx) =>
                            idx === i
                              ? m
                                ? { ...row, member_id: id, full_name: m.full_name, mobile: m.mobile, address: m.city || row.address }
                                : { ...row, member_id: "" }
                              : row,
                          ),
                        )
                      }
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label className="mb-1.5 block text-xs">Full name</Label>
                      <Input
                        value={g.full_name}
                        onChange={(e) =>
                          setGuarantors(guarantors.map((row, idx) => (idx === i ? { ...row, full_name: e.target.value } : row)))
                        }
                      />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Relationship</Label>
                      <Select
                        value={g.relationship}
                        onValueChange={(v) =>
                          setGuarantors(guarantors.map((row, idx) => (idx === i ? { ...row, relationship: v } : row)))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {RELATIONSHIPS.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Mobile</Label>
                      <Input
                        value={g.mobile}
                        onChange={(e) =>
                          setGuarantors(guarantors.map((row, idx) => (idx === i ? { ...row, mobile: e.target.value } : row)))
                        }
                      />
                    </div>
                    <div>
                      <Label className="mb-1.5 block text-xs">Address</Label>
                      <Input
                        value={g.address}
                        onChange={(e) =>
                          setGuarantors(guarantors.map((row, idx) => (idx === i ? { ...row, address: e.target.value } : row)))
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Document checklist</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDocs([...docs, { doc_type: "", party: "borrower", reference: "", is_received: false }])}
              >
                <Plus className="size-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {docs.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Switch
                    checked={d.is_received}
                    onCheckedChange={(v) => setDocs(docs.map((row, idx) => (idx === i ? { ...row, is_received: v } : row)))}
                  />
                  <Input
                    value={d.doc_type}
                    placeholder="Document name"
                    className="h-8"
                    onChange={(e) => setDocs(docs.map((row, idx) => (idx === i ? { ...row, doc_type: e.target.value } : row)))}
                  />
                  <Button variant="ghost" size="sm" onClick={() => setDocs(docs.filter((_, idx) => idx !== i))}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <SummaryRow label="Amount" value={formatCurrency(Number(amount || 0))} />
              <SummaryRow label="Tenure" value={`${tenure || 0} months`} />
              <SummaryRow label="Interest" value={`${effectiveRate}% ${product?.interest_method ?? ""}`} />
              <SummaryRow label="Guarantors" value={String(guarantors.length)} />
              <SummaryRow label="Documents received" value={`${docs.filter((d) => d.is_received).length}/${docs.length}`} />
              <Button
                className="mt-3 w-full"
                disabled={!memberId || !productId || mutation.isPending}
                onClick={() => mutation.mutate()}
              >
                {mutation.isPending ? "Submitting…" : "Submit application"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
