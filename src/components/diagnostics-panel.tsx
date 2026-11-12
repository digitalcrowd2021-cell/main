import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Activity, AlertTriangle, Bug, CheckCircle2, RefreshCw, ServerCrash, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { runServerHealthCheck } from "@/lib/diagnostics.functions";
import type { ServerHealthCheckResult } from "@/lib/diagnostics.server";
import {
  clearDiagnosticFailures,
  DIAGNOSTIC_FAILURE_EVENT,
  DIAGNOSTIC_RETRY_EVENT,
  installDiagnosticsFetchInterceptor,
  readDiagnosticFailures,
  type DiagnosticFailure,
  type DiagnosticRetry,
} from "@/lib/diagnostics-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function DiagnosticsPanel() {
  const [failures, setFailures] = useState<DiagnosticFailure[]>([]);
  const [health, setHealth] = useState<ServerHealthCheckResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const healthCheck = useServerFn(runServerHealthCheck);

  useEffect(() => {
    installDiagnosticsFetchInterceptor();
    setFailures(readDiagnosticFailures());

    const onFailure = (event: Event) => {
      const failure = (event as CustomEvent<DiagnosticFailure>).detail;
      setFailures(readDiagnosticFailures());
      toast.error(`Server error in ${failure.endpoint}`, {
        description: `Request ${failure.requestId}`,
      });
    };
    const onRetry = (event: Event) => {
      const retry = (event as CustomEvent<DiagnosticRetry>).detail;
      toast.warning(`Retrying ${retry.endpoint}`, {
        description: `Attempt ${retry.attempt + 1} of ${retry.maxAttempts}`,
      });
    };

    window.addEventListener(DIAGNOSTIC_FAILURE_EVENT, onFailure);
    window.addEventListener(DIAGNOSTIC_RETRY_EVENT, onRetry);
    return () => {
      window.removeEventListener(DIAGNOSTIC_FAILURE_EVENT, onFailure);
      window.removeEventListener(DIAGNOSTIC_RETRY_EVENT, onRetry);
    };
  }, []);

  const failingHealth = useMemo(
    () => health?.endpoints.filter((endpoint) => endpoint.status === "failing") ?? [],
    [health],
  );

  if (!import.meta.env.DEV) return null;

  async function runCheck() {
    setIsChecking(true);
    try {
      const result = await healthCheck();
      setHealth(result);
      if (result.summary.failing > 0) {
        toast.error(`${result.summary.failing} server endpoint checks failed`);
      } else {
        toast.success("Server health check completed");
      }
    } catch (error) {
      toast.error("Server health check failed", {
        description: error instanceof Error ? error.message : "Sign in and retry from the app.",
      });
    } finally {
      setIsChecking(false);
    }
  }

  function clearFailures() {
    clearDiagnosticFailures();
    setFailures([]);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="fixed bottom-4 right-4 z-50 shadow-lg" size="sm" variant={failures.length > 0 ? "destructive" : "secondary"}>
          <Bug className="size-4" />
          Diagnostics
          {failures.length > 0 && <Badge variant="secondary">{failures.length}</Badge>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] max-w-6xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ServerCrash className="size-5 text-primary" />
            Server diagnostics
          </DialogTitle>
          <DialogDescription>
            Development-only tracing for server functions, routes, request ids, retries, and recent server log lines.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs font-medium uppercase text-muted-foreground">Captured 500s</p>
            <p className="mt-2 text-3xl font-semibold tabular">{failures.length}</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs font-medium uppercase text-muted-foreground">Health failures</p>
            <p className="mt-2 text-3xl font-semibold tabular">{health?.summary.failing ?? "—"}</p>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <p className="text-xs font-medium uppercase text-muted-foreground">Health request id</p>
            <p className="mt-2 truncate text-sm font-medium tabular">{health?.requestId ?? "Not checked"}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={runCheck} disabled={isChecking}>
            {isChecking ? <RefreshCw className="size-4 animate-spin" /> : <Activity className="size-4" />}
            Run server health check
          </Button>
          <Button variant="outline" onClick={clearFailures} disabled={failures.length === 0}>
            <Trash2 className="size-4" />
            Clear captured errors
          </Button>
        </div>

        <ScrollArea className="h-[52vh] pr-3">
          <div className="space-y-5">
            <section>
              <h3 className="mb-2 text-sm font-semibold">Latest 500 diagnostics</h3>
              {failures.length === 0 ? (
                <div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No 500 responses captured in this browser session.</div>
              ) : (
                <div className="space-y-2">
                  {failures.map((failure) => (
                    <div key={failure.id} className="rounded-lg border bg-card p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{failure.endpoint}</p>
                          <p className="text-xs text-muted-foreground">{new Date(failure.at).toLocaleString()} · request {failure.requestId}</p>
                        </div>
                        <Badge variant="destructive">{failure.status === 0 ? "Network" : failure.status}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{failure.recommendation}</p>
                      <pre className="mt-2 max-h-24 overflow-auto rounded-md bg-muted p-2 text-xs text-muted-foreground">{failure.lastServerLogLine}</pre>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold">Server health check</h3>
              {!health ? (
                <div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Run the check to inspect serverFn endpoint dependencies and restart recommendations.</div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">Total {health.summary.total}</Badge>
                    <Badge className="bg-success text-success-foreground">OK {health.summary.ok}</Badge>
                    <Badge className="bg-warning text-warning-foreground">Dependency checked {health.summary.warnings}</Badge>
                    <Badge variant={health.summary.failing > 0 ? "destructive" : "outline"}>Failing {health.summary.failing}</Badge>
                  </div>
                  {failingHealth.length > 0 && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                      <div className="flex items-center gap-2 font-medium text-destructive">
                        <AlertTriangle className="size-4" />
                        Failing endpoints need attention
                      </div>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                        {health.restartActions.map((action) => (
                          <li key={action}>{action}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Endpoint</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Message</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {health.endpoints.map((endpoint) => (
                        <TableRow key={`${endpoint.file}:${endpoint.name}`}>
                          <TableCell>
                            <div className="font-medium">{endpoint.name}</div>
                            <div className="text-xs text-muted-foreground">{endpoint.file}</div>
                          </TableCell>
                          <TableCell>{endpoint.method}</TableCell>
                          <TableCell>
                            {endpoint.status === "ok" ? (
                              <Badge className="bg-success text-success-foreground"><CheckCircle2 className="size-3" /> OK</Badge>
                            ) : endpoint.status === "warning" ? (
                              <Badge className="bg-warning text-warning-foreground">Dependency</Badge>
                            ) : (
                              <Badge variant="destructive">Failing</Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-md text-xs text-muted-foreground">{endpoint.message}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}