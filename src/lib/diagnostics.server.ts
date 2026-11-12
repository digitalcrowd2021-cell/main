import { getLastServerLogLine } from "./server-diagnostics";

export type ServerHealthCheckResult = {
  checkedAt: string;
  requestId: string;
  lastServerLogLine: string;
  summary: { total: number; ok: number; failing: number; warnings: number };
  restartActions: string[];
  endpoints: Array<{
    name: string;
    file: string;
    method: "GET" | "POST";
    mode: "read" | "dependency";
    status: "ok" | "failing" | "warning";
    requestId: string;
    message: string;
    recommendation: string;
  }>;
};

type ApiClient = {
  post: <T = unknown>(path: string, body?: unknown) => Promise<T>;
};

/**
 * The Express API now owns the dependency probing (table reachability etc.);
 * this just relays the request and fills in the last server log line, which
 * only exists in this process.
 */
export async function runServerHealthCheckCore({ api }: { api: ApiClient }): Promise<ServerHealthCheckResult> {
  const result = await api.post<ServerHealthCheckResult>("/dashboard/health-check");
  return { ...result, lastServerLogLine: getLastServerLogLine() };
}
