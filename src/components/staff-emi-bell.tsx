import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Bell, Check, CheckCheck, Clock, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useSession } from "@/hooks/use-session";
import { useStaffEmiNotifications } from "@/hooks/use-staff-emi-notifications";
import {
  markAllStaffNotificationsRead,
  markStaffNotificationRead,
  type StaffEmiNotification,
} from "@/lib/staff-emi-notifications.functions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function formatNotifTimestamp(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function severityDotClass(severity: string) {
  switch (severity) {
    case "critical":
    case "serious":
      return "bg-red-600";
    case "moderate":
    case "warning":
      return "bg-amber-500";
    case "minor":
    case "upcoming":
      return "bg-orange-500";
    case "success":
      return "bg-emerald-600";
    default:
      return "bg-blue-600";
  }
}

export function StaffEmiBell() {
  const { session, can } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const canViewLoans = Boolean(session?.profile?.id) && can("loans", "view");
  const notifQuery = useStaffEmiNotifications(25);
  const markOneFn = useServerFn(markStaffNotificationRead);
  const markAllFn = useServerFn(markAllStaffNotificationsRead);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markOneFn({ data: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff-emi-notifications"] });
    },
    onError: (err: Error) => toast.error(err.message || "Failed to mark notification read"),
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllFn({}),
    onSuccess: (res) => {
      toast.success(res.marked > 0 ? `Marked ${res.marked} notification(s) as read` : "All caught up");
      queryClient.invalidateQueries({ queryKey: ["staff-emi-notifications"] });
    },
    onError: (err: Error) => toast.error(err.message || "Failed to mark all as read"),
  });

  if (!canViewLoans) return null;
  if (notifQuery.data && notifQuery.data.bell_enabled === false) return null;

  const unreadCount = notifQuery.data?.unread_count ?? 0;
  const items = notifQuery.data?.notifications ?? [];

  const handleOpenNotification = (n: StaffEmiNotification) => {
    if (!n.is_read) {
      markReadMutation.mutate(n.id);
    }
    setOpen(false);
    if (n.action_url) {
      navigate({ to: n.action_url as never });
    } else if (n.loan_id) {
      navigate({ to: `/loans/${n.loan_id}` as never });
    } else {
      navigate({ to: "/loans/emi-reminders" as never });
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="EMI Notifications"
        className="relative"
        onClick={() => setOpen((v) => !v)}
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex min-w-5 h-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(360px,calc(100vw-1.5rem))] rounded-lg border bg-card text-card-foreground shadow-xl z-50">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div>
              <p className="text-sm font-semibold">EMI & Collection Alerts</p>
              <p className="text-xs text-muted-foreground">
                {unreadCount > 0 ? `${unreadCount} unread notification(s)` : "All notifications read"}
              </p>
            </div>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
              >
                <CheckCheck className="mr-1 size-3.5" />
                Mark all read
              </Button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y">
            {notifQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading alerts…
              </div>
            ) : notifQuery.isError ? (
              <div className="flex flex-col items-center gap-2 px-4 py-6 text-center text-xs text-destructive">
                <AlertCircle className="size-5" />
                <p>Unable to load EMI notifications.</p>
                <Button size="sm" variant="outline" onClick={() => notifQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center text-xs text-muted-foreground">
                <Clock className="size-6 opacity-40" />
                <p className="font-medium text-foreground">No notifications yet</p>
                <p>Upcoming, due, overdue, and payment alerts will appear here.</p>
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    "flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50",
                    !n.is_read && "bg-primary/5",
                  )}
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", severityDotClass(n.severity))} />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => handleOpenNotification(n)}
                  >
                    <p className={cn("text-xs leading-snug", !n.is_read ? "font-semibold" : "font-medium")}>
                      {n.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{n.description}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                      <span>{formatNotifTimestamp(n.created_at)}</span>
                      <span className="inline-flex items-center gap-0.5 text-primary">
                        Open <ExternalLink className="size-2.5" />
                      </span>
                    </div>
                  </button>
                  {!n.is_read && (
                    <button
                      type="button"
                      title="Mark as read"
                      aria-label="Mark notification as read"
                      onClick={(e) => {
                        e.stopPropagation();
                        markReadMutation.mutate(n.id);
                      }}
                      className="mt-0.5 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="border-t px-3 py-2 text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full text-xs text-primary"
              onClick={() => {
                setOpen(false);
                navigate({ to: "/loans/emi-reminders" as never });
              }}
            >
              View All EMI Reminders & Overdues
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
