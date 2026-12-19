# Production readiness

**Hold release.** Both builds succeeded in a disposable source copy. The main Vite/Nitro output started on loopback 5189. The member Vite shell built independently. Express started with temporary secrets and a schema-only MariaDB instance on loopback. Its health endpoint returned HTTP 200 despite two failed migrations requiring role seeds. UC-15 is a readiness defect. No public tunnel, live process or deployment was changed.

## Configuration and recovery

- ecosystem.config.cjs points to the API entry on 4000 and built frontend on 8080. start-production.ps1 builds and references PM2 and Cloudflare Tunnel. Neither PM2 nor cloudflared resolved via command discovery. No cloudflared process or default user tunnel config was observed. Other hosts, installed services and external routing remain unverified.
- api-transport.ts chooses configured browser URL, production API hostname or relative /api. Server code uses API_URL or a loopback fallback. Verify production environment values, CORS allowlist, separate signing secrets, secure cookies, TLS, allowed hosts, health and proxy forwarding without publishing configuration. Development Vite was not used for browser acceptance.
- Source includes console error logging, backup scheduling, checksums, safety backup, staging restore and recovery status. The local backup directory contained 39 files. Count does not prove integrity, recency or recoverability. No backup contents were read and no restore, cleanup, repair or launcher was run. Validate encrypted offsite copies, retention, restore isolation, recovery targets and drill evidence before approval.
- Root and server npm ls at depth zero and full offline dependency trees exited successfully. This does not verify reproducible clean installation, release signatures, vulnerability advisories or Bun lock parity. Android build blocked by SDK. See ANDROID_APPLICATION_AUDIT.md.

## Local production-build measurements

122 route loads in headless Chromium at 390×850 and 1366×850. Median navigation DOMContentLoaded end 91.5 ms, maximum 240 ms. The server was local, fixtures small and browser caches shared. These values exclude final data readiness and are unsuitable for production latency forecasting. No production APM, query plan, traffic, load, memory retention or Android cold-start evidence was available.

Largest measured static assets include the PDF worker at 1,271,915 bytes, two fonts of 960,076 and 947,364 bytes and a 475,284-byte JavaScript chunk. These are raw asset sizes, not simultaneous first-load bytes. Measure route-specific network waterfalls, font reuse and PDF lazy loading. No duplicate request rate was inferred from the deduplicated browser observations.

## Horizontal overflow

| Page | Excess px at 390 | Excess px at 1366 |
|---|---|---|
| /accounting | 55 | 0 |
| /collections/reconciliation | 38 | 0 |
| /correction-centre | 72 | 0 |
| /dashboard | 13 | 0 |
| /loans/overdue | 124 | 0 |
| /notifications | 146 | 0 |
| /reports/deposits | 127 | 0 |
| /reports/loans | 124 | 0 |
| /deposits/$id | 111 | 0 |

These are document-level widths after a short wait. Inspect controls and table containers under realistic data before implementing UI changes. UC-27 to UC-35 record the individual detections. The other pages had no excess in this sample.
