import { dismissReadPush, parseNotificationRoute } from "@/lib/push-notifications";
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ExternalLink, Inbox } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { getMemberToken } from "@/lib/member-api";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QueryErrorBanner } from "@/components/ui/loading";

export const Route = createFileRoute("/member/_portal/notifications")({
  head: () => ({
    meta: [{ title: "Notifications | Member Portal" }],
  }),
  component: MemberNotificationsPage,
});

interface MemberNotification {
  id: string;
  transfer_id: string | null;
  event_type: string | null;
  category: string;
  deep_link: string | null;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

const notifApi = {
  list: (filter: string, before: string | null) =>
    apiRequest<{ items: MemberNotification[]; unread_count: number; next_cursor: string | null }>(
      `/member/notifications?filter=${encodeURIComponent(filter)}&limit=25${before ? "&before=" + encodeURIComponent(before) : ""}`,
      { token: getMemberToken() },
    ),
  markRead: (id: string) =>
    apiRequest<{ ok: boolean }>(`/member/notifications/${id}/read`, {
      method: "POST",
      token: getMemberToken(),
    }),
  markAllRead: () =>
    apiRequest<{ ok: boolean }>(`/member/notifications/read-all`, {
      method: "POST",
      token: getMemberToken(),
    }),
};

function MemberNotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<MemberNotification | null>(null);

  const notifQuery = useInfiniteQuery({
    queryKey: ["member-notifications-center", filter],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => notifApi.list(filter, pageParam),
    getNextPageParam: (page) => page.next_cursor,
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => notifApi.markRead(id),
    onSuccess: (_, id) => {
      void dismissReadPush(id);
      void queryClient.invalidateQueries({ queryKey: ["member-notifications-center"] });
      void queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
    },
  });

  const markAllMut = useMutation({
    mutationFn: () => notifApi.markAllRead(),
    onSuccess: () => {
      void dismissReadPush();
      toast.success("All notifications marked as read");
      void queryClient.invalidateQueries({ queryKey: ["member-notifications-center"] });
      void queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
    },
  });

  const items = notifQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadCount = notifQuery.data?.pages[0]?.unread_count ?? 0;

  function openItem(item: MemberNotification) {
    setSelected(item);
    if (!item.is_read) {
      markReadMut.mutate(item.id);
    }
  }

  function handleDeepLink(item: MemberNotification) {
    setSelected(null);
    const target = parseNotificationRoute(item.deep_link);
    void navigate({ to: target.to as never, ...(target.search ? { search: target.search as never } : {}) });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold sm:text-2xl">
            <Bell className="size-5 text-primary" />
            Notification Centre
            {unreadCount > 0 && <Badge>{unreadCount} unread</Badge>}
          </h1>
          <p className="text-sm text-muted-foreground">
            Transaction alerts, EMI &amp; deposit reminders, and society announcements.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={unreadCount === 0}
          loading={markAllMut.isPending}
          onClick={() => markAllMut.mutate()}
        >
          <CheckCheck className="mr-1.5 size-4" /> Mark all as read
        </Button>
      </div>

      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">Unread</TabsTrigger>
          <TabsTrigger value="transaction">Transactions</TabsTrigger>
          <TabsTrigger value="loan">Loans &amp; EMI</TabsTrigger>
          <TabsTrigger value="deposit">Deposits</TabsTrigger>
          <TabsTrigger value="general">Announcements</TabsTrigger>
        </TabsList>
      </Tabs>

      {notifQuery.isError && (
        <QueryErrorBanner
          title="Could not load notifications"
          message={notifQuery.error instanceof Error ? notifQuery.error.message : undefined}
          onRetry={() => void notifQuery.refetch()}
          isRetrying={notifQuery.isFetching}
        />
      )}

      {notifQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
            <Inbox className="size-8 opacity-40" />
            <p className="text-sm">No notifications in this category yet.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => (
            <Card
              key={item.id}
              onClick={() => openItem(item)}
              className={`cursor-pointer transition-colors hover:bg-muted/40 ${
                !item.is_read ? "border-primary/40 bg-primary/[0.03]" : ""
              }`}
            >
              <CardContent className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!item.is_read && <span className="size-2 rounded-full bg-primary" />}
                    <p className="text-sm font-semibold text-foreground">{item.title}</p>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {item.category}
                    </Badge>
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{item.message}</p>
                  <p className="text-[11px] text-muted-foreground/80">{formatDateTime(item.created_at)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {notifQuery.hasNextPage && (
        <Button variant="outline" className="w-full" disabled={notifQuery.isFetching}
          loading={notifQuery.isFetchingNextPage} onClick={() => void notifQuery.fetchNextPage()}>
          Load older notifications
        </Button>
      )}

      <Dialog open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        <DialogContent className="sm:max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.title}</DialogTitle>
                <DialogDescription>{formatDateTime(selected.created_at)}</DialogDescription>
              </DialogHeader>
              <div className="rounded-md border bg-muted/30 p-3 text-sm leading-relaxed text-foreground">
                {selected.message}
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Close
                </Button>
                {selected.deep_link && (
                  <Button onClick={() => handleDeepLink(selected)}>
                    <ExternalLink className="mr-1.5 size-4" /> View Details
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
