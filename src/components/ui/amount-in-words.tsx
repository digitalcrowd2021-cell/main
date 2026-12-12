import { amountInWords } from "@/lib/format";

export function AmountInWords({
  value,
  className = "",
}: {
  value: string | number | null | undefined;
  className?: string;
}) {
  const num = Number(String(value ?? "").replace(/,/g, ""));
  if (value === "" || value === null || value === undefined || !Number.isFinite(num)) {
    return null;
  }
  return (
    <p
      className={`mt-1 select-none text-[11px] font-medium text-muted-foreground ${className}`}
      aria-live="polite"
    >
      {amountInWords(value)}
    </p>
  );
}
