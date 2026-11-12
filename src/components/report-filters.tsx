import { useMemo, useState } from "react";
import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { financialYearFor, recentFinancialYears } from "@/lib/fy";
import { formatDate } from "@/lib/format";
import { useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";

export type Period = { from: string; to: string; label: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Financial-year aware period state shared by every report screen.
 * Defaults to the current financial year of the society.
 */
export function usePeriod(): [Period, (next: Partial<Period>) => void, { fyStart: string | null }] {
  const { session } = useSession();
  const fyStart = session?.society?.financial_year_start ?? null;
  const fy = useMemo(() => financialYearFor(new Date(), fyStart), [fyStart]);
  const [period, setPeriod] = useState<Period>({ from: fy.start, to: iso(new Date()), label: fy.label });

  const update = (next: Partial<Period>) => setPeriod((p) => ({ ...p, ...next }));
  return [period, update, { fyStart }];
}

type Preset = { key: string; label: string; range: () => { from: string; to: string; label: string } };

function presets(fyStart: string | null): Preset[] {
  const today = new Date();
  return [
    {
      key: "today",
      label: "Today",
      range: () => ({ from: iso(today), to: iso(today), label: "Today" }),
    },
    {
      key: "7d",
      label: "Last 7 days",
      range: () => {
        const d = new Date(today);
        d.setDate(d.getDate() - 6);
        return { from: iso(d), to: iso(today), label: "Last 7 days" };
      },
    },
    {
      key: "month",
      label: "This month",
      range: () => ({
        from: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: iso(today),
        label: "This month",
      }),
    },
    {
      key: "fy",
      label: "This FY",
      range: () => {
        const fy = financialYearFor(today, fyStart);
        return { from: fy.start, to: iso(today), label: fy.label };
      },
    },
  ];
}

/**
 * Filter bar with financial-year selection, quick presets and explicit dates.
 * `extra` renders additional module-specific filters inline.
 */
export function ReportFilters({
  period,
  onChange,
  fyStart,
  extra,
  className,
  singleDate,
}: {
  period: Period;
  onChange: (next: Partial<Period>) => void;
  fyStart?: string | null;
  extra?: React.ReactNode;
  className?: string;
  singleDate?: boolean;
}) {
  const years = useMemo(() => recentFinancialYears(5, fyStart ?? null), [fyStart]);
  const selectedFy = years.find((y) => y.start === period.from && y.end === period.to)?.label ?? "custom";

  return (
    <div className={cn("mb-6 flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-3", className)}>
      <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <CalendarRange className="size-4" /> Period
      </span>

      <Select
        value={selectedFy}
        onValueChange={(label) => {
          const fy = years.find((y) => y.label === label);
          if (fy) onChange({ from: fy.start, to: fy.end, label: fy.label });
        }}
      >
        <SelectTrigger className="w-40">
          <SelectValue placeholder="Financial year" />
        </SelectTrigger>
        <SelectContent>
          {selectedFy === "custom" && <SelectItem value="custom">Custom range</SelectItem>}
          {years.map((y) => (
            <SelectItem key={y.label} value={y.label}>
              {y.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {presets(fyStart ?? null).map((p) => (
        <Button
          key={p.key}
          type="button"
          size="sm"
          variant={period.label === p.range().label ? "secondary" : "ghost"}
          onClick={() => onChange(p.range())}
        >
          {p.label}
        </Button>
      ))}

      {!singleDate && (
        <Input
          type="date"
          className="w-40"
          value={period.from}
          max={period.to}
          onChange={(e) => onChange({ from: e.target.value, label: "Custom" })}
        />
      )}
      <Input
        type="date"
        className="w-40"
        value={period.to}
        min={singleDate ? undefined : period.from}
        onChange={(e) =>
          onChange(singleDate ? { from: e.target.value, to: e.target.value, label: "Custom" } : { to: e.target.value, label: "Custom" })
        }
      />

      <Badge variant="outline" className="ml-auto whitespace-nowrap">
        {singleDate ? `As of ${formatDate(period.to)}` : `${formatDate(period.from)} – ${formatDate(period.to)}`}
      </Badge>
      {extra}
    </div>
  );
}

/** Human readable range label used in export headers. */
export function periodLabel(period: Period, singleDate = false) {
  return singleDate
    ? `As of ${formatDate(period.to)}`
    : `${formatDate(period.from)} – ${formatDate(period.to)} (${period.label})`;
}
