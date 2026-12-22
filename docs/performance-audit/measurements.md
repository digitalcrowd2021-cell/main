# Measurement record

[Audit summary](README.md) · [Module and SQL review](modules-and-sql.md)

Observed on 20 December 2026, approximately 12:16–12:25 IST, from one Windows workstation. All HTTP durations are milliseconds. Public tests used normal serial browsing and spaced requests. No stress, saturation or concurrency test was run. These samples capture variability over minutes, not a population percentile.

## Public HTTP and localhost

Five separate curl processes per URL, interleaved over five rounds with 650 ms pauses. HTTPS, automatic compression negotiation, no login or existing cookies. All 30 responses were HTTP 200 and Cloudflare `DYNAMIC`. DNS can use the OS cache. TCP and TLS are incremental. TTFB and total are cumulative from request start. Columns are independent medians. HTML came from `unitycredit.in` and API results from `api.unitycredit.in`. [Public HTTP samples](public-http.csv)

| GET path | DNS | TCP | TLS | TTFB | Total | Total range | Median wire body bytes |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/` | 16.8 | 31.1 | 43.8 | 175.4 | 211.1 | 202.8–342.2 | 5,448 |
| `/auth` | 13.9 | 31.6 | 44.8 | 176.9 | 203.1 | 193.0–301.6 | 4,032 |
| `/member/login` | 16.3 | 32.4 | 43.9 | 168.0 | 186.7 | 175.2–193.4 | 3,095 |
| `/api/health` | 10.4 | 31.8 | 42.0 | 167.7 | 167.9 | 154.8–203.4 | 45 |
| `/api/auth/signup-open` | 15.3 | 32.1 | 44.2 | 177.3 | 177.4 | 166.3–237.8 | 14 |
| `/api/app-version/public` | 11.2 | 34.1 | 45.9 | 165.9 | 166.2 | 154.9–176.6 | 356 |

A separate initial member HTML request took 945.9 with 916.4 TTFB. One staff DNS sample reached 120.2. Neither was typical. A health request on the website hostname returned HTML 404, consistent with `src/lib/api-transport.ts:1–16` choosing the separate API hostname for the public site. Use the API hostname for health monitoring. Health includes a database connectivity check. It does not exercise authentication or reports.

The cross-origin login requests can incur a browser preflight. Single standalone `OPTIONS` requests using the public site's origin and expected headers returned 204 in 168.9 for staff and 192.3 for members. These fresh-connection measurements include DNS, connection and TLS. Browser connection reuse changes the cost. No credential POST followed. A single anonymous `GET /api/auth/session` returned the expected 401 in 189.5 with `private, no-store` and `DYNAMIC`. This measures rejection only.

### Local comparison

Both configured ports refused initial connections. The existing Nitro build was run in an isolated Node process on a temporary loopback port with `NODE_ENV=production`. A local client in that process fetched only public HTML, closing the connection between requests. It exited after seven rounds. Round zero includes the first application request. Rounds 1–6 form the warm medians. Headers here mean time to the fetch response object. [Local SSR samples](local-ssr.csv)

| Path | First local total | Warm local headers | Warm local total | Public HTTPS total |
|---|---:|---:|---:|---:|
| `/` | 955.50 | 6.11 | 6.58 | 211.1 |
| `/auth` | 14.21 | 7.38 | 7.58 | 203.1 |
| `/member/login` | 43.92 | 4.48 | 4.61 | 186.7 |

Only the first home request paid full process warm-up. The warm staff series included a 43.27 ms outlier. The local artifact and public deployment have different entry and CSS hashes, and the tests used different hosts, clients and transport. Subtracting these numbers would **not isolate tunnel latency**. Local API comparison was unavailable. Starting Express would call `prepareDatabase()` and start notification, reminder and backup jobs in `server/src/index.js:138–154`.

## Browser and first render

Headless Chrome 159.0.8154.108 with Playwright, 1365 × 768 desktop and a Pixel 5 browser profile. Mobile emulation used 5 Mbit/s down, 1 Mbit/s up, 100 ms configured latency and 4× CPU slowdown. Each run used a new browser context within one Chrome process. Network infrastructure caches could remain warm. Observers recorded paint, long tasks, layout shifts excluding recent input, and click events. Initial capture continued for about two seconds after the load and control check. These are laboratory observations. [Run-level results](browser.csv) · [Selected waterfalls](waterfalls.csv)

| Route and profile | Runs | TTFB | FCP | LCP | Load event | Largest long task | CLS |
|---|---:|---:|---:|---:|---:|---:|---:|
| Home desktop | 3 | 216 | 988 | 988 | 1,637 | 54 | 0 |
| Staff desktop | 3 | 174 | 300 | 300 | 586 | 55 | 0 |
| Member desktop | 3 | 173 | 316 | 884 | 526 | 53 | 0 |
| Home mobile | 1 | 496 | 1,260 | 1,260 | 2,640 | 238 | 0 |
| Member mobile | 1 | 178 | 972 | 2,588 | 1,817 | 242 | 0 |

Timing columns are medians except the maximum long task. The member desktop outlier had a 199 ms TTFB, 952 ms FCP, 5,124 ms LCP and 5,582 ms load. Its largest content was an image. No individual resource breakdown was saved for that outlier. The slow interval followed the first byte, but the specific cause of that run remains unknown. On the emulated member page the load event preceded the appearance of form controls at about 2,133 ms. It also preceded image LCP. On home the LCP element was a span, so a quick paint alone does not establish working navigation.

| Browser run | Transition after home settled | Click to input with layout plus next frame | Event Timing, longest interaction entry |
|---|---|---:|---:|
| 0 | Desktop to member | 193.4 | 40 |
| 3 | Desktop to staff | 74.7 | 32 |
| 6 | Desktop to member | 460.5 | 32 |
| 10 | Emulated mobile to member | 676.3 | 104 |

Event Timing measures response to the click. Navigation also includes the route's subsequent asynchronous work. Four clicks cannot establish real-user INP. Collect field p75 LCP, INP and CLS by device and route, omitting user data, before declaring compliance.

### Network waterfall and dependency evidence

| First desktop sample | App JS requests | Encoded JS bytes | Decoded JS bytes | JS files under 1 KiB decoded | Visible resource body bytes |
|---|---:|---:|---:|---:|---:|
| Home | 55 | 505,703 | 1,624,120 | 33 | 545,080 |
| Staff | 53 | 505,187 | 1,622,382 | 31 | 544,664 |
| Member | 56 | 518,689 | 1,666,828 | 34 | 775,076 |

Visible body bytes sum Resource Timing encoded sizes excluding the document. Cross-origin details may be zero. Transfer size includes browser-reported overhead. Waterfall rows retain only public app resources for runs 0, 1, 2, 9 and 10. Header columns are available for the first three runs. Browser-injected and Cloudflare telemetry paths are omitted.

- Home HTML contained 54 module preload references. In run 0 most scripts began at 223–225 ms. CSS completed at 1,245, main entry at 1,396, Recharts at 2,009 and jsPDF at 2,136. The public entry `index-BOPRK7AD.js` contained **static imports** of both vendors, app shell, letterhead and export code. No Vite development client appeared. These imports explain the downloads even though `src/lib/export.ts:135` and `src/lib/print.ts:58` use dynamic imports. Check shared dependencies in the generated graph around `vite.config.ts` manual chunks. Removing a chunk name alone does not establish lazy loading.
- Run 0 main entry was 141,625 encoded / 476,465 decoded bytes, styles 23,861 / 147,185, Recharts 101,384 / 386,072 and jsPDF 133,186 / 401,281. Chrome received Zstandard for these assets. App shell and icon modules were also fetched. No html2canvas, PDF.js worker, QR decoder or font file appeared on the three recorded desktop entry waterfalls. The printer icon and PDF generation are separate costs.
- The local 17 December Nitro output contains 176 JS files totaling 3,059,608 raw bytes and 913,632 bytes individually gzipped at level 6. One CSS file totals 143,003 raw and 22,681 gzip bytes. Of the JS files, 75 are smaller than 1 KiB. The local entry `index-D4SKro9Q.js` is 472,844 bytes. Other large local files include html2canvas 199,485, `index.es` 151,428 and jsQR 130,301. These are build totals, not a single visit. Separate route chunks exist for loans, transfers, reports and other screens.
- The 7,680-byte WebP logo was small. In the mobile member run, three banner requests began at 2,131–2,143 ms and finished at 2,527–2,606 ms. The corresponding images were 58,552, 98,382 and 59,976 bytes. `src/routes/member/login.tsx:380–390,743–753` contains desktop and mobile carousels. Lazy attributes on nonfirst images did not prevent the adjacent downloads. No duplicate image transfer was established.
- On fresh public routes there were no Unity API calls on home or member login and one signup-availability GET on each staff visit. Those three reads took 108, 93 and 95 ms in Chrome. No public refresh loop or duplicate application request was seen.

### Cold versus warm follow-up

A separate Chrome profiler run measured one fresh visit followed by a normal reload per path. Control time is the first animation frame with a nonzero-width staff link or login input. Profiling adds overhead. These are excluded from the main medians.

| Route | First / reload control | First / reload load event | First hashed transfer bytes | Hashed resources with zero transfer on reload |
|---|---:|---:|---:|---:|
| Home | 331 / 189 | 3,393 / 213 | 546,917 | 56 of 56 |
| Staff | 329 / 198 | 714 / 215 | 545,291 | 54 of 54 |
| Member | 1,580 / 245 | 1,500 / 219 | 559,566 | 57 of 57 |

Chrome reported function calls in both vendor files even on public screens, with 490 of 2,164 Recharts functions and 77 of 728 jsPDF functions entered in each initial profile. This reflects shared code and initialization. It does not imply chart drawing or PDF creation. Function counts do not measure unused bytes.

### Print font downloads

Separate GETs of the two public UnitySans files returned HTTP 200, gzip, Cloudflare MISS and `max-age=14400` on both passes. Regular took 2,590 and 2,935 ms, bold 2,593 and 2,782 ms. First-pass wire sizes were 546,191 and 535,001 bytes. First-pass download rates were about 211 and 206 kB/s on this client. The local originals total 1,907,440 bytes. `src/lib/letterhead.ts:191–208` loads both in parallel and memoizes the promise, so do not sum the times. These tests measure a dependency of first export, not an actual PDF or print job.

## Host, tunnel and cache controls

- **Origin visibility.** Local Cloudflared service stopped, no connector process, no listeners on 4000 or 8080. Read-only `cloudflared tunnel info credit-coop` showed one Windows connector created at 11:26:37 IST with two Mumbai and one Hyderabad connection at 12:17 and 12:24 IST. Version 2026.8.2 reported an update available. No change in these snapshots and no failed requests in the 30-sample series. This cannot exclude reconnects, packet loss or intermittent congestion. Origin ingress rules, protocol, connector metrics, edge overrides and production process environment were unavailable.
- **Workstation only.** Windows 11 Pro, Ryzen 5 3500, six logical processors, 5% CPU snapshot. RAM 31.93 GiB visible, 15.50 GiB free. C drive 128.2 GiB free of 475.9, G drive 144.7 of 443.2. Physical disk sample showed 0% activity and zero queued requests. Browser and editor process groups used roughly 2,809, 2,668 and 1,996 MiB of summed working sets. Four Node processes were development tooling, approximately 88, 61, 58 and 58 MiB. Two MySQL processes formed a service parent and child with one listener. No local duplicate Unity processes or removable production tasks were established.
- **Isolated frontend.** Node 24.20.0. Module import 72.6 ms. Resident memory after import, first round and final round was 56.80, 81.92 and 88.24 MiB. Heap used was 9.02, 25.83 and 27.80 MiB. Event-loop monitor at 10 ms resolution showed a 938.5 ms first-round maximum and 18.2 ms p95 / 41.1 ms maximum after reset. Import, rendering, client and instrumentation shared a process. This short run cannot diagnose a leak. Compare post-GC heap floors and RSS across similar traffic periods on the live web and API processes.
- **Startup.** `package.json` uses file checks before and after Vite build and `start:prod` serves Nitro. `ecosystem.config.cjs` specifies one fork each for the API and web process, production mode, 450M restart threshold per process and a loopback upstream. `start-production.ps1` checks checkout state, updates, builds, attempts tunnel startup and uses PM2 or direct Node. `UNITY-CREDIT-STARTUP.bat` still runs Vite dev. `start-unity.bat` forcibly stops listeners before building. No launcher was invoked. Public hashed assets and HTML support a production build. Actual supervisor, instance counts, restarts and environment on the remote server are unverified.
- **Cache policy.** Homepage hashed JS and CSS had `public, max-age=31536000, immutable` and mostly edge HIT. The logo was revalidated with four-hour freshness. Public HTML was dynamic. `server/src/index.js:63–85` enables compression and sets `private, no-store` on API paths except health after parsers. Health had no explicit cache directive. Signup and version samples were private. `src/server.ts:76–89` assigns public caching by asset paths and image extensions if a prior header is absent. TanStack server functions create a separate response via `src/lib/api-middleware.ts`. An upstream API directive alone cannot prove the final policy.
- **Privacy verification still required.** On an authorized isolated environment, verify final headers for successful and error responses including session, server functions, statements, receipts, photos, documents, downloads and redirects. Require private no-store for protected responses, explicit CDN bypass and no shared reuse across accounts. Inspect cache rules for cookie and authorization handling. Do not record bodies, tokens, query strings or member identifiers. Do not apply public caching to solve authenticated latency.

A workstation interface snapshot showed 67,306 bytes/s received and 4,379 sent. These are traffic levels only. Origin upload/download capacity, CPU, memory, disk, process counts and tunnel-only latency require production-host telemetry. Compare simultaneous origin-loopback and public probes on the **same release**, connector reconnect counters and ISP utilization. A speed test on this client would measure the wrong network.
