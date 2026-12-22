import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { useState } from "react";
import { toast } from "sonner";
import { getSociety, updateNumberingSeries } from "@/lib/society.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/settings/")({
  head: () => ({
    meta: [
      { title: "Numbering & Settings | Co-operative Society Management System" },
      { name: "description", content: "Configure document numbering series and branches." },
      { property: "og:title", content: "Numbering & Settings" },
      { property: "og:description", content: "Configure document numbering series and branches." },
    ],
  }),
  component: () => (
    <PermissionGate module="settings" action="view">
      <SettingsPage />
    </PermissionGate>
  ),
});

type SeriesRow = { id: string; series_key: string; label: string; prefix: string; next_number: number; padding: number };

function SettingsPage() {
  const queryClient = useQueryClient();
  const fetchSociety = useServerFn(getSociety);
  const save = useServerFn(updateNumberingSeries);
  const { data, isLoading } = useQuery({
    queryKey: ["society"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/society") : fetchSociety()),
  });
  const [draft, setDraft] = useState<Record<string, Partial<SeriesRow>>>({});

  if (isLoading) return <Skeleton className="h-72 w-full" />;
  const series = (data?.series ?? []) as unknown as SeriesRow[];

  return (
    <>
      <PageHeader
        title="Numbering & settings"
        description="Prefixes and running numbers used for members, accounts and vouchers."
      />

      <Card>
        <CardHeader>
          <CardTitle>Numbering series</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {series.map((s) => {
            const d = { ...s, ...draft[s.id] };
            const preview = `${d.prefix}${String(d.next_number).padStart(Number(d.padding), "0")}`;
            return (
              <div key={s.id} className="grid items-end gap-3 rounded-md border p-3 md:grid-cols-5">
                <div>
                  <p className="text-sm font-medium">{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.series_key}</p>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Prefix</label>
                  <Input
                    value={d.prefix}
                    onChange={(e) => setDraft((p) => ({ ...p, [s.id]: { ...p[s.id], prefix: e.target.value } }))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Next number</label>
                  <Input
                    type="number"
                    min={1}
                    value={String(d.next_number)}
                    onChange={(e) => setDraft((p) => ({ ...p, [s.id]: { ...p[s.id], next_number: Number(e.target.value) } }))}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Padding</label>
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={String(d.padding)}
                    onChange={(e) => setDraft((p) => ({ ...p, [s.id]: { ...p[s.id], padding: Number(e.target.value) } }))}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <code className="rounded bg-muted px-2 py-1 text-xs">{preview}</code>
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await save({
                          data: {
                            id: s.id,
                            prefix: String(d.prefix),
                            next_number: Number(d.next_number),
                            padding: Number(d.padding),
                          },
                        });
                        await queryClient.invalidateQueries({ queryKey: ["society"] });
                        toast.success(`${s.label} series updated`);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Update failed");
                      }
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            );
          })}
          {series.length === 0 && <p className="text-sm text-muted-foreground">No numbering series configured.</p>}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Branches</CardTitle>
        </CardHeader>
        <CardContent>
          {(data?.branches ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Head office only — no additional branches configured.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data!.branches.map((b: any) => (
                <li key={b.id} className="flex justify-between rounded-md border p-3">
                  <span>
                    <strong>{b.code}</strong> · {b.name}
                  </span>
                  <span className="text-muted-foreground">{b.city ?? "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
