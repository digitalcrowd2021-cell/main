import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, Clock } from "lucide-react";
import { useSession } from "@/hooks/use-session";
import { getStaffEmiPopup, postStaffEmiPopupAction } from "@/lib/staff-emi-notifications.functions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/format";

export function StaffEmiLoginPopup() {
  const { session, can } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const canViewLoans = Boolean(session?.profile?.id) && can("loans", "view");
  const fetchPopup = useServerFn(getStaffEmiPopup);
  const sendAction = useServerFn(postStaffEmiPopupAction);

  const popupQuery = useQuery({
    queryKey: ["staff-emi-popup", session?.profile?.id],
    queryFn: () => fetchPopup({}),
    enabled: canViewLoans,
    refetchInterval: canViewLoans ? 60_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const actionMutation = useMutation({
    mutationFn: (vars: { action: "shown" | "snooze" | "dismiss"; snooze_minutes?: number }) =>
      sendAction({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff-emi-popup"] });
    },
  });

  useEffect(() => {
    if (popupQuery.data?.should_show) {
      setOpen(true);
    }
  }, [popupQuery.data?.should_show]);

  if (!canViewLoans || !popupQuery.data?.summary) return null;

  const s = popupQuery.data.summary;
  const snoozeMins = popupQuery.data.default_snooze_minutes || 30;

  const handleViewPending = () => {
    actionMutation.mutate({ action: "shown" });
    setOpen(false);
    navigate({
      to: "/loans/emi-reminders" as never,
      search: (s.overdue_count > 0 ? { tab: "overdue" } : { tab: "today" }) as never,
    });
  };

  const handleRemindLater = () => {
    actionMutation.mutate({ action: "snooze", snooze_minutes: snoozeMins });
    setOpen(false);
  };

  const handleDismiss = () => {
    actionMutation.mutate({ action: "dismiss" });
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && open) {
          handleDismiss();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <BellRing className="size-5 text-primary" />
            Daily EMI Collection & Overdue Summary
          </DialogTitle>
          <DialogDescription>
            Live collection status for {s.ist_today} (IST). Review pending and overdue installments.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-300">Today&apos;s Scheduled EMIs</p>
            <p className="mt-1 text-lg font-bold tabular-nums">{s.todays_total_scheduled_count}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatCurrency(s.todays_total_scheduled_amount)}
            </p>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <p className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="size-3.5" /> Collected Today
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(s.todays_collected_amount)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              Remaining: {formatCurrency(s.todays_remaining_amount)} ({s.todays_remaining_count})
            </p>
          </div>

          <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-900/60 dark:bg-red-950/30">
            <p className="flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300">
              <AlertTriangle className="size-3.5" /> Overdue EMIs
            </p>
            <p className="mt-1 text-lg font-bold text-red-700 dark:text-red-300 tabular-nums">
              {s.overdue_count} ({s.overdue_members_count} members)
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              Outstanding: {formatCurrency(s.overdue_amount)}
            </p>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              <CalendarClock className="size-3.5" /> Tomorrow&apos;s Upcoming
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums">{s.tomorrows_upcoming_count}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatCurrency(s.tomorrows_upcoming_amount)}
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleDismiss}>
              Dismiss
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleRemindLater}>
              <Clock className="mr-1.5 size-3.5" />
              Remind Me Later ({snoozeMins}m)
            </Button>
          </div>
          <Button type="button" size="sm" onClick={handleViewPending}>
            View Pending Collections
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
