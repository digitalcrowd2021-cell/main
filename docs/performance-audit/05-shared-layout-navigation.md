# 05 — Shared Layout and Navigation Performance Audit

## 1. Layout & Navigation Architecture

- `_authenticated/route.tsx` wraps all 37 internal pages in `<AppShell><Outlet /></AppShell>` (`src/components/app-shell.tsx`).
- Because `AppShell` lives in the parent layout route, **client-side navigation between `/_authenticated/*` routes does NOT unmount the sidebar or re-fetch `/auth/session`** (TanStack Router preserves parent layout state, and `useSession` has `staleTime: 60_000`).
- **Exception — `onAuthTokenChange` in `src/routes/__root.tsx:128-132`:** Whenever the access token changes (e.g., background token refresh), `onAuthTokenChange` calls `router.invalidate()` AND `queryClient.invalidateQueries()`, causing every active query and route loader on screen to refetch simultaneously.

## 2. Specific Findings

### Finding `PERF-NAV-01` — High: Full-Screen Blocking Loader in `AppShell` Until Session Resolves
- **Affected Roles:** All 8 internal roles
- **Source Location:** `src/components/app-shell.tsx:165-167, 291`
- **Root Cause:** `if (sessionLoading && !session) return <FullPageLoader ... />` blocks both the sidebar and `<main>` (including child route data fetching if child components are unmounted until `session` arrives).
- **Recommended Solution:** Seed `["session"]` on login and return lightweight session metadata from `/auth/refresh` so `session` is immediately hydrated before `<AppShell>` renders.

### Finding `PERF-NAV-02` — Medium: `GlobalSearch` Proxies Through Nitro SSR (`useServerFn`) and Hits Heavy `/members/list`-Style Query
- **Affected Roles:** All internal roles with header access
- **Source Location:** `src/components/app-shell.tsx:312-387` (`GlobalSearch`), `src/lib/members.functions.ts:65-70` (`searchEverything`)
- **Root Cause:**
  - `GlobalSearch` debounces at `250 ms` (good) and tracks `latestQueryRef` (good), but calls `useServerFn(searchEverything)` instead of `api.post("/members/search", ...)` directly, incurring the Nitro `:8080` → Express `:4000` double-hop.
  - Also, `GlobalSearch` renders for roles that lack `members:view` (e.g., `ca_auditor` or restricted `staff`), showing a toast `"Search is not available for your role"` on input.
- **Recommended Solution:** Call `api.post("/members/search")` directly (with `AbortController` signal cancellation) and hide/disable `GlobalSearch` when `!can("members", "view")`.

### Finding `PERF-NAV-03` — Medium: Route Transitions Trigger Default TanStack Query Refetching When `staleTime` Expires
- **Source Location:** `src/router.tsx:10` (`staleTime: 30_000`, `defaultPreloadStaleTime: 30_000`)
- **Root Cause:** `staleTime: 30_000` is reasonable, but `defaultPendingMs: 150` + `defaultPendingMinMs: 250` (`src/router.tsx:28-29`) forces a minimum **250 ms** pending skeleton flash whenever a route loader/chunk takes ≥150 ms.
- **Assessment:** Keep `refetchOnWindowFocus: false` (already set in `src/router.tsx:12`). No unnecessary WebSocket connections or global polling timers exist in `AppShell` (only Member Portal uses `member-shell.tsx` notification polling).

### Finding `PERF-NAV-04` — Low: Static Navigation Filtering Recomputed on Every `AppShell` Render
- **Source Location:** `src/components/app-shell.tsx:199-239`
- **Assessment:** `NAV` has 10 groups and ~36 items; `NAV.map` + `can(...)` takes < 0.2 ms, so it is **not** a bottleneck.
