import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";
import { getMember, listMembers } from "@/lib/members.functions";
import { api } from "@/lib/api";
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
  excludeIds = [],
  clearLabel,
  multiple = false,
}: {
  value?: string;
  onChange: (id: string, member: MemberRow | null) => void;
  placeholder?: string;
  excludeIds?: string[];
  clearLabel?: string;
  multiple?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [cachedSelected, setCachedSelected] = useState<MemberRow | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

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
    queryFn: () => {
      const payload = {
        search: debouncedSearch,
        status: "all",
        kycStatus: "all",
        page: 1,
        pageSize: 15,
        sortBy: "full_name" as const,
        sortDir: "asc" as const,
        compact: true,
        include_photos: false,
      };
      if (typeof window !== "undefined") {
        return api.post<{ items: MemberRow[] }>("/members/list", payload);
      }
      return fetchMembers({ data: payload });
    },
    staleTime: 30_000,
  });

  const rows = ((data?.items ?? []) as unknown as MemberRow[]).filter((m) => !excludeIds.includes(m.id));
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
    setOpen(multiple);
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
        <div className="relative min-w-0 flex-1">
          <Input
            aria-label={placeholder}
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={open && rows[highlightedIndex] ? listId + "-" + highlightedIndex : undefined}
            role="combobox"
            autoComplete="off"
            value={open || !selected ? search : displayLabel}
            placeholder={selected && open ? displayLabel : !open && clearLabel ? clearLabel : placeholder}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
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
              } else if (e.key === "Enter") {
                e.preventDefault();
                const choice = rows[highlightedIndex];
                if (choice && search === debouncedSearch) handleSelect(choice);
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
        <Button
          type="button"
          aria-label="Toggle member search"
          variant="outline"
          size="icon"
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronsUpDown className="size-4" />
        </Button>
      </div>
      {open && (
        <div
          id={listId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 shadow-lg"
        >
          {clearLabel && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              className="w-full rounded px-2 py-2 text-left text-sm hover:bg-muted"
              onClick={handleClear}
            >
              {clearLabel}
            </button>
          )}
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
              role="option"
              id={listId + "-" + idx}
              aria-selected={m.id === value}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              className={cn(
                "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent/10",
                (m.id === value || idx === highlightedIndex) && "bg-accent/10",
              )}
              onClick={() => handleSelect(m)}
            >
              <span className="min-w-0 break-words">
                <span className="font-medium">{m.full_name}</span>
                <span className="block text-xs text-muted-foreground">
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
