import { useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export const fadeUp = {};
export const stagger = {};

/** Fades and rises content into view once using lightweight CSS animation. */
export function FadeIn({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <div
      className={cn("uc-fade-up", className)}
      style={delay ? { animationDelay: `${delay}s` } : undefined}
    >
      {children}
    </div>
  );
}

/** Staggers direct children (wrap each in <StaggerItem>). */
export function Stagger({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("uc-stagger", className)}>{children}</div>;
}

export function StaggerItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("uc-fade-up", className)}>{children}</div>;
}

/** Animates a number from its previous value to the next one. */
export function useCountUp(value: number, duration = 700) {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);

  useEffect(() => {
    const from = displayRef.current;
    if (from === value) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (value - from) * eased;
      displayRef.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(tick);
      else displayRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return display;
}

export type StatTone = "default" | "primary" | "success" | "warning" | "danger";

const toneClass: Record<StatTone, string> = {
  default: "",
  primary: "border-primary/30 bg-primary/5",
  success: "border-success/30 bg-success/5",
  warning: "border-warning/30 bg-warning/5",
  danger: "border-destructive/30 bg-destructive/5",
};

/** Animated KPI tile used across reports and dashboards. */
export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  icon: Icon,
  format,
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: StatTone;
  icon?: React.ComponentType<{ className?: string }>;
  format: (n: number) => string;
}) {
  const animated = useCountUp(value);
  const formatted = format(animated);
  const valueSizeClass =
    formatted.length >= 16
      ? "text-sm sm:text-base"
      : formatted.length >= 13
        ? "text-base sm:text-[17px]"
        : "text-xl";
  return (
    <div className="min-w-0 uc-fade-up transition-transform duration-200 hover:-translate-y-[3px]">
      <Card className={cn("h-full overflow-hidden transition-shadow hover:shadow-md", toneClass[tone])}>
        <CardContent className="flex items-start gap-3 p-4">
          {Icon && (
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-background/70">
              <Icon className="size-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className={cn("mt-1 break-words font-semibold leading-tight tabular-nums", valueSizeClass)} title={formatted}>
              {formatted}
            </p>
            {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
