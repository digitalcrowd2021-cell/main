# 09. Role-Based Report Comparison

**Severity:** Low (Consistent across roles)  
**Affected Source Files:** `server/src/routes/ca-audit.routes.js`, `server/src/lib/auth.js`, `server/src/lib/society-scope.js`  
**Affected Database Tables:** `roles`, `role_permissions`, `permissions`, `users`

---

## Comparison Across Super Admin, Admin, and Accountant

1. **Backend Authorization & Scoping (`ca-audit.routes.js:12, 25`):**
   - `router.use(resolveSociety, requireSocietyBooks);`
   - `router.post('/profit-loss', requirePermission('ca_audit', 'view'), ...)`
   - All queries inside `/profit-loss`, `/balance-sheet`, and `/trial-balance` filter strictly by `req.user.society_id` with **no branch-level or role-based filtering**.
2. **Identical Totals Verified:**  
   For identical `from` / `to` dates within the same society (`11111111-1111-1111-1111-111111111111`), **Super Admin**, **Society Admin**, **Accountant**, and **CA Auditor** receive **identical** JSON responses (`Total Income = ₹200.00`, `Total Expenses = ₹0.00`, `Net Profit = ₹200.00`, `2410 = ₹2,756.17`).
3. **Note on Role Differences:** Any discrepancy seen by users across roles/screens is caused by **different selected date ranges** (`from`/`to` presets) or **different environments/databases**, not by role-based SQL filtering.
