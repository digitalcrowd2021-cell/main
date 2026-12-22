# 14 — Performance Baseline

## 1. Verified Static & Build Baseline

| Metric | Measured Value | Target | Status |
|---|---|---|---|
| Total `.output/public/assets` size | **3.05 MB** | < 1.5 MB initial | Needs lazy-loading |
| Main client bundle (`index-*.js`) | **461.8 KB** | < 250 KB | Above target |
| PDF/Canvas vendor chunks (`jspdf` + `html2canvas`) | **586.7 KB** (`391.9 + 194.8`) | On-demand only | Eagerly imported via `export.ts` |
| Charting vendor chunk (`recharts`) | **377.0 KB** | Lazy-loaded | Eagerly imported on Dashboard |
| QR scanner chunk (`jsQR`) | **127.2 KB** | Lazy-loaded | Eagerly imported on Dashboard |
| CSS bundle (`styles-*.css`) | **139.7 KB** | < 150 KB | Acceptable |
| `createServerFn` double-hop wrappers | **115** | 0 for client reads | Needs direct `api.*` migration |
| DB queries per `requireAuth` request | **3–4 queries** | 0–1 (cached) | Above target |
| Login → Dashboard auth requests | **2** (`login` + duplicate `session`) | 1 (`login` seeds cache) | Above target |
| Page reload → Dashboard sequential hops | **3** (`refresh` → `session` → `dashboard`) | 1–2 | Above target |
| Audit workstation CPU / RAM | Ryzen 5 3500 (`43%`), `31.93 GB` (`15.71 GB` free) | Healthy | Healthy locally |

## 2. Live Runtime Baseline (Unavailable — Requires Production Sampling)

The following targets require live measurement once `UNITY SERVER PC` (`:8080`, `:4000`, `credit-coop`) is online:

| Operation | Target | Audit Status |
|---|---|---|
| Initial website loading | < 2.0 s | Unavailable (`https://www.unitycredit.in` timed out) |
| Internal user login | < 1.0 s | Unavailable (live server offline) |
| Dashboard loading | < 2.0 s | Unavailable (live server offline) |
| Page navigation | < 500 ms | Unavailable (live server offline) |
| Member & account search | < 300 ms | Unavailable (live server offline) |
| Normal API response (P50 / P95) | < 300 ms | Unavailable (live server offline) |
| Financial transaction processing | < 1.0 s | Unavailable (live server offline) |
| LCP / INP / CLS | ≤ 2.5 s / ≤ 200 ms / ≤ 0.1 | Unavailable (live server offline) |
