# Unity Credit performance audit

**20 December 2026 · Audit only · Repository fc70c2c · No optimizations applied**

The strongest measured explanation for slow **first visits** is the amount of JavaScript loaded before sign-in. The public homepage fetched 55 application scripts, including the chart and PDF bundles. The two bundles alone accounted for **234,570 of 505,703 encoded JavaScript bytes**. In a separate repeat visit, Chrome reused every hashed homepage asset and the load event dropped from 3,393 to 213 ms.

The strongest **signed-in performance risks** are full account histories on the member dashboard, three extra SQL requests per loan, a full portfolio report for one staff widget, and fetching data for inactive tabs. These are confirmed code paths. Production latency for them is unknown. There is also a **conditional reporting risk** where row limits precede totals. Verify this before changing list performance.

The live site responded while this workstation had neither Unity process listening. The tunnel showed a remote connector. No production process metrics, authenticated traces or production database plans were available here. **The audit cannot attribute the slowdown to origin capacity, MySQL or the tunnel, or certify the signed-in targets.**

## Results against the requested targets

All timings below are milliseconds. Browser runs used fresh Chrome contexts. Desktop values are medians of three unless otherwise indicated. See [measurement details](measurements.md) and [module and SQL review](modules-and-sql.md).

| User goal | Evidence | Assessment |
|---|---|---|
| Initial website under 2,000 | Desktop homepage load 1,637, range 1,225–2,194. Emulated mobile 2,640 | 2 of 3 desktop runs met it. Mobile missed. Load event is a proxy for readiness. |
| Login under 1,000 | Staff and member page load medians 586 and 526. One member load reached 5,582. | Submission unmeasured. Both successful and failed attempts can write records. |
| Normal API under 300 | Health, signup availability and version medians 167.9, 177.4 and 166.2. All 15 public API samples under 300 | Pass for these three public reads only. Business API times unavailable. |
| Dashboard under 2,000 | Source and local query plans only | Unverified for every role |
| Navigation under 500 where feasible | Landing to staff input 75. Landing to member input 193 and 461 desktop, 676 emulated mobile | All three desktop clicks met it. Mobile missed. Protected transitions unmeasured. |
| Member search under 300 | Local unmatched search count and page repeat medians 0.68 and 0.89, excluding application work | End-to-end search unverified |
| LCP at most 2,500 | Desktop home 988, staff 300, member 884. Member worst 5,124 and emulated mobile 2,588 | 2 of 11 lab loads missed. No field percentile available. |
| INP at most 200 | Four click interaction durations of 40, 32, 32 and 104 | Insufficient for field INP or a pass. No sustained signed-in interaction sample. |
| CLS at most 0.1 | 0 in all 11 sampled initial windows | Within target in the lab. Later layout shifts and field CLS unknown. |

## Findings in priority order

Priority combines likely user impact with the risk of incorrect financial reporting. The proposed work below requires approval. Benefits are estimates of avoidable work unless explicitly measured. No time saving has been verified by a release.

| Priority | Finding and evidence | Recommended change and expected gain | Risk and required check |
|---|---|---|---|
| **Critical, conditional** | Savings lists cap at 500 before summing balances, collections cap each source at 500 before search and totals, savings reports derive activity from at most 2,000 transactions. No live discrepancy established. | First compare full authorized totals against displayed totals on representative boundary cases. Separate full-scope aggregates from paginated detail. This allows smaller pages without losing totals. | A different filter, date cutoff, scope or reversal rule can misstate reports. Require reconciliation and financial sign-off. Stored balances were untouched. |
| **High** | The production entry statically imports jsPDF and Recharts. They reached all three public screens, consuming 46.4% of first homepage JS bytes. | Isolate shared utilities and move chart and PDF dependencies behind their actual routes or actions. Potential ceiling of 235 KB per fresh entry, about 375 ms of serial transfer at 5 Mbit/s before protocol overhead. | Shared code remains necessary. Check generated imports, hydration, exports and first chart/print latency. The transfer estimate is not a predicted LCP gain. |
| **High** | Member dashboard requests all savings and deposit transactions. Member loans and staff diagnostics each use 1 + 3N queries. | Fetch account summaries first, load history by cursor, batch loan reads by authorized IDs. At 100 loans, 301 statements could become about 4 before any batch splitting. | Retain status, ordering, rounding, reversals, account ownership and exactly the same loan calculations. Compare outputs for partial disbursements and closed loans. |
| **High** | Staff overdue widget requests the loan report. Transfer dashboard starts five or six queries for multiple tabs. Accountant screen starts four unconditional queries. | Give the widget a summary response, reuse the same calculation inputs and load reports on demand. Defer the transfer report alone to avoid six SQL statements on initial open. | Delayed detail and stale figures. Verify as-of dates, permissions, freshness after postings and time to first tab use. |
| **High** | Member, deposit, loan, savings, collection and journal searches use raw input in query keys. Member results can include a photo per row. Deposits filter in Node, journals page in the browser. | Coalesce typing, cancel superseded reads, prioritize exact identifiers, retrieve only required fields and page at the server. A burst of six keystrokes could become one search. | Debouncing adds visible delay. Preserve substring search, branch restrictions, full exports and stable page boundaries. Never cancel or automatically replay a posting. |
| **High** | Express sets private cache controls, but authenticated success responses and edge rules could not be verified. The web server uses path rules for public files. | Verify every protected response path at the edge and origin before extending static caching. Limit public caching to an explicit public asset set. | A wrong cache key or broad rule could disclose financial information. Block changes until cross-session isolation tests pass. No public caching of private data was observed. |
| **Medium** | On the emulated member page the first banner started at 2,131 ms. Three banners added 216,910 bytes. Two PDF font requests each took 2.59–2.93 s in separate tests. | Prioritize just the visible banner as early as the session gate safely permits. Defer neighbors, saving up to 158,358 early bytes. Test a smaller print font set and versioned public caching. | Avoid exposing login content while locked. Check carousel navigation, font licensing, local scripts, rupee glyphs, layout and print fidelity. |
| **Medium** | Cold local SSR showed a 938 ms event-loop delay spike. Backup work uses synchronous file operations. Background delivery processes items sequentially. | Measure warm-up after releases, stream backup work off request handlers, and measure queue age before considering bounded concurrency. | Extra workers can exhaust the pool or duplicate notifications. Preserve leases, idempotency, backup integrity and restore tests. |
| **Medium** | SQL plans show scans, temporary results and sorts on small local tables. Frontend and schema versions differ from the deployed application. | Verify production query digests and test the candidate indexes in the [SQL review](modules-and-sql.md#candidate-indexes) on a representative copy. Expect fewer scanned and sorted rows where selective. | Indexes cost disk, write time and deployment locks. Reject changes without measured benefit. |
| **Medium** | Staff renewal can trigger overlapping invalidation paths. The member shell fetches up to 100 notifications for a badge and the notification screen requests 25 separately. | Coordinate refresh and invalidate only affected queries. Use an unread count for the badge or reuse a compatible page. | Check simultaneous tabs, expiry, account switching, logout, notification delivery and read state. Preserve all session checks. |
| **Low** | Multiple launch scripts exist, including a Vite development path. The installed connector reported an available update. | Confirm and document the actual supervised launch command and connector configuration, then evaluate upgrades separately. Prevent accidental development serving or duplicate schedulers. | A launcher change or connector upgrade could interrupt service. Require a rollback plan and a separately approved window. |

## Recommended phases after approval

1. **Establish a production baseline and verify totals.** Correlate existing, redacted route timings, database digests, pool waits, host metrics and tunnel telemetry at peak and quiet times. Validate totals just below, at and above each cap on a representative isolated dataset. Verify private cache policies and role boundaries. Escalate discrepancies before tuning.
2. **Reduce initial browser work.** Inspect the generated import graph after each change. Test public entry, both login forms, cold and warm navigation, phone WebView and first PDF. Compare compressed bytes, main-thread work and time to visible controls.
3. **Reduce work per screen.** Start with member history and loan batching, then the overdue widget, transfer and accountant tabs, search, photos and journals. Test full exports separately. Compare identical authorized results including reversals and totals. Keep financial logic unchanged.
4. **Tune proven bottlenecks.** Test one index or worker change at a time against production-like cardinalities. Compare query counts, rows examined, p50/p95 latency, lock waits, queue delay, CPU and memory. Release gradually only after approval, with rollback on latency, correctness or privacy regressions.

### Evidence and scope

- [Network, browser, server and tunnel measurements](measurements.md) include test conditions, caveats and links to the sanitized CSVs.
- [Module review, query evidence and candidate indexes](modules-and-sql.md) maps screens to routes and source locations.
- Only audit documentation was added. No builds, database writes, login attempts, production service changes, disruptive traffic or financial operations were performed. The API startup path runs migrations and schedulers, so it was left stopped. A short-lived, loopback-only instance of the existing frontend artifact served public HTML for comparison and exited. The pre-existing edit to `android/app/build.gradle` was left intact.
