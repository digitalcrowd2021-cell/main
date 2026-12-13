import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";
import { getMember, listMembers } from "@/lib/members.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type MemberRow = {
  id: string;
  member_number: string;
  full_name: string;
  mobile: string;
  city?: string | null;
  primary_account?: string | null;
};

/** Searchable member selector used across the finance modules. */
export function MemberPicker({
  value,
  onChange,
  placeholder = "Search member by name, ID, mobile or account #",
}: {
  value?: string;
  onChange: (id: string, member: MemberRow | null) => void;
  placeholder?: string;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [cachedSelected, setCachedSelected] = useState<MemberRow | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchMembers = useServerFn(listMembers);
  const fetchMemberById = useServerFn(getMember);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 180);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!value) {
      setCachedSelected(null);
    }
  }, [value]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const { data, isFetching, isError, error } = useQuery({
    queryKey: ["member-picker", debouncedSearch],
    queryFn: () =>
      fetchMembers({
        data: {
          search: debouncedSearch,
          status: "all",
          kycStatus: "all",
          page: 1,
          pageSize: 15,
          sortBy: "full_name",
          sortDir: "asc",
        },
      }),
    staleTime: 30_000,
  });

  const rows = (data?.items ?? []) as unknown as MemberRow[];
  const matchedInRows = rows.find((r) => r.id === value);

  const { data: fetchedSingle } = useQuery({
    queryKey: ["member-picker-single", value],
    queryFn: () => fetchMemberById({ data: { id: value! } }),
    enabled: Boolean(value && !matchedInRows && cachedSelected?.id !== value),
    staleTime: 60_000,
  });

  const selected: MemberRow | undefined =
    matchedInRows ??
    (cachedSelected?.id === value ? cachedSelected : undefined) ??
    (fetchedSingle?.member ? (fetchedSingle.member as unknown as MemberRow) : undefined);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [debouncedSearch, open]);

  const handleSelect = (m: MemberRow) => {
    setCachedSelected(m);
    onChange(m.id, m);
    setSearch("");
    setDebouncedSearch("");
    setOpen(false);
  };

  const handleClear = () => {
    setCachedSelected(null);
    setSearch("");
    setDebouncedSearch("");
    onChange("", null);
    setOpen(false);
  };

  const displayLabel = selected
    ? `${selected.full_name} (${selected.member_number}${selected.primary_account ? ` · ${selected.primary_account}` : ""})`
    : "";

  return (
    <div ref={containerRef} className="relative">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Input
            value={open || !selected ? search : displayLabel}
            placeholder={selected && open ? displayLabel : placeholder}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setSearch(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                setOpen(true);
                return;
              }
              if (!open) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlightedIndex((prev) => Math.min(prev + 1, Math.max(0, rows.length - 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightedIndex((prev) => Math.max(0, prev - 1));
              } else if (e.key === "Enter" && rows[highlightedIndex]) {
                e.preventDefault();
                handleSelect(rows[highlightedIndex]);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {isFetching && open && (
            <Loader2 className="absolute right-2.5 top-2.5 size-4 animate-spin text-muted-foreground" />
          )}
        </div>
        {value && (
          <Button type="button" variant="outline" size="icon" title="Clear selection" onClick={handleClear}>
            <X className="size-4" />
          </Button>
        )}
        <Button type="button" variant="outline" size="icon" onClick={() => setOpen((o) => !o)}>
          <ChevronsUpDown className="size-4" />
        </Button>
      </div>
      {open && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 shadow-lg">
          {isError && (
            <p className="p-3 text-xs text-destructive">
              {error instanceof Error ? error.message : "Failed to load members"}
            </p>
          )}
          {!isError && isFetching && rows.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">Searching members…</p>
          )}
          {!isError && !isFetching && rows.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">No matching members found</p>
          )}
          {rows.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className={cn(
                "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent/10",
                (m.id === value || idx === highlightedIndex) && "bg-accent/10",
              )}
              onClick={() => handleSelect(m)}
            >
              <span className="min-w-0 truncate">
                <span className="font-medium">{m.full_name}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {m.member_number} · {m.mobile}
                  {m.primary_account ? ` · ${m.primary_account}` : ""}
                </span>
              </span>
              {m.id === value && <Check className="ml-2 size-4 shrink-0 text-success" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
