# 13 — Cloudflare Tunnel and Network Performance Audit

## 1. Live Connectivity Measurements (2026-12-20)

| Target | Result | Measured Time | Notes |
|---|---|---|---|
| `http://localhost:8080/` | Connection refused | — | Not running on audit workstation |
| `http://localhost:4000/api/health` | Connection refused | — | Not running on audit workstation |
| `https://www.unitycredit.in/` | Timed out (`15s` limit) | > 15,000 ms | Production server / `credit-coop` tunnel unreachable during audit |

Because the production server (`UNITY SERVER PC`) and `credit-coop` tunnel were offline/unreachable during the audit window, live DNS, TLS handshake, TTFB, and upload-bandwidth numbers could not be captured.

---

## 2. Verified Network, Caching & Tunnel Architecture Findings

### Finding `PERF-NET-01` — High: Double-Hop `useServerFn` Traffic Amplifies Tunnel/Origin Latency
- **Root Cause:** Every admin page using `useServerFn` (`115` functions) routes browser requests to `https://www.unitycredit.in/_serverFn/...` (port `8080`), where Nitro proxies to `http://127.0.0.1:4000/api/...`. While the second hop is local loopback, Nitro SSR middleware (`requireApiAuth`) parses cookies/headers, validates Zod schemas, and re-serializes responses, adding unnecessary latency on top of Cloudflare Tunnel round-trips.
- **Recommended Solution:** Call `https://api.unitycredit.in/api/...` (or `/api/...` directly) from authenticated client routes, bypassing Nitro `_serverFn`.

### Finding `PERF-NET-02` — Medium: Static Asset Caching & Compression Verification
- **Verified in `server/src/index.js:63`:** `compression()` is enabled on Express (`:4000`).
- **Verified in `server/src/routes/auth.routes.js:22`:** `Cache-Control: private, no-store` is set on auth cookie endpoints (correct — never publicly cache authenticated APIs, balances, or member data).
- **To Verify on Production `UNITY SERVER PC` & Cloudflare Dashboard:**
  1. Confirm Nitro (`.output/server/index.mjs` on `:8080`) serves hashed `/assets/*` files (`index-D4SKro9Q.js`, `styles-B_SECWo9.css`, etc.) with `Cache-Control: public, max-age=31536000, immutable`.
  2. Confirm Cloudflare Caching rules cache `/assets/*` and `/*.webp` at the edge while **bypassing cache** for `/api/*` and `/_serverFn/*`.
  3. Confirm `cloudflared tunnel info credit-coop` shows healthy QUIC/HTTP2 connections with low packet loss on `UNITY SERVER PC`.
