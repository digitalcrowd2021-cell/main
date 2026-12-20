# 04 — Authentication and Login Performance Audit

## Finding `PERF-AUTH-01` — Critical: Post-Login Duplicate Session Fetch & Page-Reload Token Waterfall
- **Affected Roles:** All 8 internal roles
- **Affected Routes:** `/auth`, `/_authenticated/*`
- **Source Locations:**
  - `src/lib/api.ts:39` (`let accessToken: string | null = null`)
  - `src/routes/_authenticated/route.tsx:7-26` (`beforeLoad`)
  - `src/routes/auth.tsx:63, 73-77` (`isSignupOpen()`, `signIn()`, `queryClient.removeQueries({ queryKey: ["session"] })`)
  - `src/hooks/use-session.ts:8-19` (`useSession`)
  - `server/src/routes/auth.routes.js:168-184` (`/refresh`), `204-219` (`/session`)
- **Root Cause:**
  1. On `/auth` mount, `isSignupOpen()` (`GET /api/auth/signup-open`) fires unconditionally to check if `users === 0`.
  2. `POST /api/auth/login` already runs `loadAccess(user.id)` and returns `{ token, user, roles, permissions }`. However, `auth.tsx:75` calls `queryClient.removeQueries({ queryKey: ["session"] })` instead of seeding `["session"]` via `queryClient.setQueryData(...)`. Immediately after navigating to `/dashboard`, `AppShell` mounts, sees no `session` cache, renders `<FullPageLoader message="Verifying your Unity Credit session…" />`, and fires `GET /api/auth/session` — duplicating the DB work.
  3. On every browser refresh (`F5`) or new tab, `accessToken` is `null` in memory (`api.ts:39`). `_authenticated/route.tsx:9-11` blocks routing in `beforeLoad` to call `POST /api/auth/refresh` (which acquires a DB transaction in `rotateRefreshToken` to rotate the cookie), then `<AppShell>` mounts and fires `GET /api/auth/session`, and only after `session` resolves does the child route render/fetch (`app-shell.tsx:291`).
- **Evidence:** Verified in `src/routes/auth.tsx:73-77`, `src/routes/_authenticated/route.tsx:7-26`, `src/components/app-shell.tsx:165-167, 291`.
- **Measured Performance:** 3 sequential network round-trips before dashboard data paints on reload (`refresh` → `session` → `dashboard`). Live millisecond timings unavailable because production server was offline during audit.
- **Recommended Solution:**
  1. Seed `queryClient.setQueryData(["session"], ...)` in `signIn` / `auth.tsx` (fetching society info in `/login` or lazily) so `/dashboard` renders immediately without `GET /api/auth/session`.
  2. Have `POST /api/auth/refresh` optionally return the lightweight session/society context (or combine `/refresh` + `/session` bootstrap) to cut reload auth from 2 sequential requests to 1.
  3. Cache `signup-open` on the backend (`false` once `users > 0`, invalidated only on user deletion) instead of running `COUNT(*)` on every `/auth` visit.
- **Estimated Improvement:** 400–900 ms faster login transition and page-reload time-to-interactive.
- **Implementation Risk:** Low (preserves HttpOnly refresh cookie rotation and memory-only JWT security).
- **Required Regression Tests:** Login redirect for all 8 roles, F5 reload on deep routes, multi-tab logout sync, expired session redirect to `/auth?expired=1`.

---

## Finding `PERF-AUTH-02` — High: `requireAuth` Runs 3–4 MySQL Queries on Every API Request
- **Affected Roles:** All 8 internal roles
- **Affected Modules:** Every authenticated `/api/*` endpoint
- **Source Location:** `server/src/lib/auth.js:26-57, 60-66, 75-100`
- **Root Cause:**
  On **every single** authenticated API call, `requireAuth` executes:
  1. `assertStaffSession(payload)` → `SELECT id FROM refresh_tokens WHERE family_id=? AND subject_type='staff' AND subject_id=? AND revoked_at IS NULL AND expires_at > NOW(6) LIMIT 1`
  2. `queryOne('SELECT id, society_id, ... FROM users WHERE id = ?', [payload.sub])`
  3. `loadAccess(payload.sub)` → `SELECT ur.role_code FROM user_roles ur JOIN users u ... WHERE ur.user_id = ?` (only the `role_code → permissions` mapping is cached for 30s; `user_roles`, `users`, and `refresh_tokens` are **never** cached).
- **Supporting Evidence:** Verified in `server/src/lib/auth.js:27, 62-64, 88-97`. Note `EXPLAIN` on `refresh_tokens` showed `ix_rt_subject` with `filtered: 5.26` (`Using where`) because `family_id` and `revoked_at` are not in a composite index with `(subject_type, subject_id)`.
- **Recommended Solution:**
  1. Add a short-lived (e.g., 5–15 second) in-memory session/user/role cache keyed by `${userId}:${familyId}`, explicitly invalidated on `/logout`, `/change-password`, `revokeStaffSessions`, and `rbac` user/role updates.
  2. Add composite index `ix_rt_active_session (family_id, subject_type, subject_id, revoked_at, expires_at)` on `refresh_tokens`.
- **Estimated Improvement:** 30–60% reduction in total MySQL queries per page load; 5–15 ms saved per API call.
- **Implementation Risk:** Medium (must guarantee immediate cache invalidation on role change, deactivation, password change, and logout).
- **Required Regression Tests:** Immediate 401/403 after logout, password change, user deactivation, and role revocation.

---

## Finding `PERF-AUTH-03` — Low: `bcrypt` Cost 10 on Login (Expected Security Baseline)
- **Source Location:** `server/src/lib/auth.js:7-8` (`bcrypt.hash(plain, 10)`, `bcrypt.compare`).
- **Assessment:** Cost factor 10 (~60–100 ms CPU on Ryzen 5 3500) is appropriate and should **not** be weakened. It only runs on `/login` and `/change-password`.
