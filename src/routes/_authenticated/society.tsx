import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { getSociety, updateSociety } from "@/lib/society.functions";
import { societySchema, type SocietyFormValues } from "@/lib/schemas";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { INDIAN_STATES } from "@/lib/constants";

export const Route = createFileRoute("/_authenticated/society")({
  head: () => ({
    meta: [
      { title: "Society Profile | Co-operative Society Management System" },
      { name: "description", content: "Registration details, financial year and working days of the society." },
      { property: "og:title", content: "Society Profile" },
      { property: "og:description", content: "Registration details and financial year configuration." },
    ],
  }),
  component: () => (
    <PermissionGate module="society" action="view">
      <SocietyPage />
    </PermissionGate>
  ),
});

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function SocietyPage() {
  const queryClient = useQueryClient();
  const fetchSociety = useServerFn(getSociety);
  const save = useServerFn(updateSociety);
  const { data, isLoading } = useQuery({
    queryKey: ["society"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/society") : fetchSociety()),
  });
  const [values, setValues] = useState<SocietyFormValues | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.society && !values) {
      const s = data.society;
      setValues({
        name: s.name,
        registration_number: s.registration_number ?? "",
        registration_date: s.registration_date ?? "",
        address: s.address ?? "",
        city: s.city ?? "",
        district: s.district ?? "",
        state: s.state ?? "",
        pincode: s.pincode ?? "",
        contact_number: s.contact_number ?? "",
        email: s.email ?? "",
        pan: s.pan ?? "",
        gstin: s.gstin ?? "",
        logo_url: s.logo_url ?? "",
        financial_year_start: s.financial_year_start ?? "",
        financial_year_end: s.financial_year_end ?? "",
        working_days: s.working_days ?? [],
      });
    }
  }, [data, values]);

  if (isLoading || !values) return <Skeleton className="h-96 w-full" />;
  const set = (patch: Partial<SocietyFormValues>) => setValues((v) => ({ ...(v as SocietyFormValues), ...patch }));
  const days = values.working_days ?? [];

  async function handleSave() {
    const parsed = societySchema.safeParse(values);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    setBusy(true);
    try {
      await save({ data: { id: data!.society!.id, values: parsed.data } });
      await queryClient.invalidateQueries({ queryKey: ["society"] });
      await queryClient.invalidateQueries({ queryKey: ["session"] });
      toast.success("Society profile saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Society profile" description="Details printed on every report and certificate." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Registration</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <Label>Society name</Label>
              <Input value={values.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Registration number</Label>
              <Input value={values.registration_number ?? ""} onChange={(e) => set({ registration_number: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Registration date</Label>
              <Input type="date" value={values.registration_date ?? ""} onChange={(e) => set({ registration_date: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>PAN</Label>
              <Input value={values.pan ?? ""} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} />
            </div>
            <div className="space-y-1.5">
              <Label>GSTIN</Label>
              <Input value={values.gstin ?? ""} onChange={(e) => set({ gstin: e.target.value.toUpperCase() })} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact &amp; address</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <Label>Address</Label>
              <Textarea rows={2} value={values.address ?? ""} onChange={(e) => set({ address: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input value={values.city ?? ""} onChange={(e) => set({ city: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>District</Label>
              <Input value={values.district ?? ""} onChange={(e) => set({ district: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>State</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={values.state ?? ""}
                onChange={(e) => set({ state: e.target.value })}
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>PIN code</Label>
              <Input maxLength={6} value={values.pincode ?? ""} onChange={(e) => set({ pincode: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Contact number</Label>
              <Input value={values.contact_number ?? ""} onChange={(e) => set({ contact_number: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input type="email" value={values.email ?? ""} onChange={(e) => set({ email: e.target.value })} />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Financial year &amp; working days</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <Label>FY start</Label>
              <Input type="date" value={values.financial_year_start ?? ""} onChange={(e) => set({ financial_year_start: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>FY end</Label>
              <Input type="date" value={values.financial_year_end ?? ""} onChange={(e) => set({ financial_year_end: e.target.value })} />
            </div>
            <div className="space-y-1.5 md:col-span-3">
              <Label>Working days</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS.map((d) => (
                  <Button
                    key={d}
                    type="button"
                    size="sm"
                    variant={days.includes(d) ? "default" : "outline"}
                    onClick={() =>
                      set({ working_days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] })
                    }
                  >
                    {d}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Button onClick={handleSave} disabled={busy}>
                {busy ? "Saving…" : "Save society profile"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
