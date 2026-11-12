import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown } from "lucide-react";
import { listMembers } from "@/lib/members.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type MemberRow = { id: string; member_number: string; full_name: string; mobile: string };

/** Searchable member selector used across the finance modules. */
export function MemberPicker({
  value,
  onChange,
  placeholder = "Search member by name, number or mobile",
}: {
  value?: string;
  onChange: (id: string, member: MemberRow) => void;
  placeholder?: string;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const fetchMembers = useServerFn(listMembers);

  const { data } = useQuery({
    queryKey: ["member-picker", search],
    queryFn: () =>
      fetchMembers({
        data: { search, status: "all", kycStatus: "all", page: 1, pageSize: 12, sortBy: "full_name", sortDir: "asc" },
      }),
  });

  const rows = (data?.items ?? []) as unknown as MemberRow[];
  const selected = rows.find((r) => r.id === value);

  return (
    <div className="relative">
      <div className="flex gap-2">
        <Input
          value={open || !selected ? search : `${selected.full_name} (${selected.member_number})`}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setOpen(true);
          }}
        />
        <Button type="button" variant="outline" size="icon" onClick={() => setOpen((o) => !o)}>
          <ChevronsUpDown className="size-4" />
        </Button>
      </div>
      {open && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 shadow-lg">
          {rows.length === 0 && <p className="p-3 text-sm text-muted-foreground">No members found</p>}
          {rows.map((m) => (
            <button
              key={m.id}
              type="button"
              className={cn(
                "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent/10",
                m.id === value && "bg-accent/10",
              )}
              onClick={() => {
                onChange(m.id, m);
                setSearch("");
                setOpen(false);
              }}
            >
              <span>
                <span className="font-medium">{m.full_name}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {m.member_number} · {m.mobile}
                </span>
              </span>
              {m.id === value && <Check className="size-4 text-success" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
