// Run manually against a local schema. Only empty table structures and permission mappings are copied.
import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import express from "express";
import sharp from "sharp";
import { config } from "./src/config.js";
import { today } from "./src/lib/util.js";
const uuid = crypto.randomUUID;
assert(["localhost", "127.0.0.1", "::1"].includes(config.db.host));
const source = config.db.database;
assert.match(source, /^\w+$/);
const db = "test_savings_" + uuid().replaceAll("-", "");
const admin = await mysql.createConnection(config.db);
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "unity-savings-"));
await fs.mkdir(path.join(tmp, "assets"));
await fs.copyFile(
  new URL("./assets/Membership Form.pdf", import.meta.url),
  path.join(tmp, "assets", "Membership Form.pdf"),
);
process.chdir(tmp);
await admin.query("CREATE DATABASE " + db);
let server, pool;
try {
  const [tables] = await admin.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema=? AND table_type='BASE TABLE'",
    [source],
  );
  for (const { t } of tables) {
    assert.match(t, /^\w+$/);
    if (t !== "savings_withdrawal_verifications")
      await admin.query("CREATE TABLE " + db + ".`" + t + "` LIKE `" + source + "`.`" + t + "`");
  }
  for (const name of ["permissions", "role_permissions"])
    await admin.query("INSERT INTO " + db + "." + name + " SELECT * FROM `" + source + "`." + name);
  config.db.database = db;
  config.jwt.secret = crypto.randomBytes(32).toString("hex");
  const database = await import("./src/db.js");
  pool = database.pool;
  const { query: q, queryOne: one } = database;
  assert.equal((await one("SELECT DATABASE() d")).d, db);
  // Simulate the original schema only in this newly created, empty copy.
  for (const { Field } of await q("SHOW COLUMNS FROM members"))
    if (/^(photo_version|photo_updated_|signature_)/.test(Field))
      await q("ALTER TABLE members DROP COLUMN " + Field);
  if (await one("SHOW COLUMNS FROM savings_transactions LIKE 'idempotency_key'"))
    await q("ALTER TABLE savings_transactions DROP COLUMN idempotency_key");
  const { migrateSavingsVerification } = await import("./src/services/migrate-savings-verification.js");
  await migrateSavingsVerification();
  const sid = uuid();
  await q(
    "INSERT INTO societies(id,name,working_days,holidays,interest_config) VALUES (?,'Unity Credit Test Society','[]','[]','{}')",
    [sid],
  );
  for (const code of ["1000", "1010", "2000"])
    await q(
      "INSERT INTO account_heads(id,society_id,code,name,account_type,is_cash,is_bank) VALUES(UUID(),?,?,?,?,?,?)",
      [sid, code, code, code === "2000" ? "liability" : "asset", code === "1000", code === "1010"],
    );
  const { requireAuth, signToken } = await import("./src/lib/auth.js");
  const { errorHandler } = await import("./src/lib/http.js");
  async function staff(role, society = sid) {
    const id = uuid();
    await q("INSERT INTO users(id,society_id,full_name,password_hash) VALUES (?,?,'Test Operator','disabled')", [
      id,
      society,
    ]);
    await q("INSERT INTO user_roles(id,user_id,role_code,society_id) VALUES(UUID(),?,?,?)", [id, role, society]);
    const family = uuid();
    await q(`INSERT INTO refresh_tokens(id,token_hash,family_id,subject_type,subject_id,expires_at)
      VALUES(UUID(),?,?,'staff',?,DATE_ADD(NOW(), INTERVAL 1 HOUR))`, [crypto.randomBytes(32).toString('hex'), family, id]);
    return signToken({ id }, family);
  }
  const token = await staff("super_admin"),
    viewer = await staff("staff"),
    other = await staff("super_admin", uuid()),
    cashier = await staff("cashier");
  const app = express();
  app.use(express.json({ limit: "6mb" }));
  app.use("/api/auth", (await import("./src/routes/auth.routes.js")).default);
  app.use("/api", requireAuth);
  for (const r of [
    "members",
    "savings",
    "membership-fees",
    "accounting",
    "wallet",
    "collections",
    "savings-reports",
  ])
    app.use("/api/" + r, (await import("./src/routes/" + r + ".routes.js")).default);
  app.use(errorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  async function api(route, data, auth = token, expected = 200) {
    const response = await fetch(url + route, {
      method: data ? "POST" : "GET",
      headers: { Authorization: "Bearer " + auth, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (route.endsWith("application-pdf") && response.ok) return Buffer.from(await response.arrayBuffer());
    const body = await response.json();
    assert.equal(response.status, expected, route + " " + (body.error || response.status));
    return body;
  }
  // Non-biometric image codec samples, only in the ephemeral test directory.
  const sample = async (color) =>
    "data:image/png;base64," +
    (
      await sharp({ create: { width: 32, height: 24, channels: 4, background: color } })
        .png()
        .toBuffer()
    ).toString("base64");
  const x = await sample("#56789a"),
    y = await sample("#765432");
  async function create(n, images = {}) {
    const m = await api("/members/create", {
      full_name: "Test Member " + n,
      mobile: "900000000" + n,
      kyc: { aadhaar_number: "00000000000" + n },
      ...images,
    });
    const a = await api("/savings/open", { member_id: m.id });
    return { m, a };
  }
  const { m, a } = await create(1, { photo_data_url: x, signature_data_url: y }),
    second = await create(2);
  const id = m.id,
    aid = a.id,
    ctx = (account = aid) => api("/savings/withdrawal-context", { savings_account_id: account });
  const image = (kind, action, data, reason, expected = 200, who = token, mid = id) =>
    api("/members/" + kind + "/" + action, { id: mid, data_url: data, reason }, who, expected);
  const missing = await ctx(second.a.id);
  assert(!missing.photo_data_url && !missing.signature_data_url && !missing.verification_token);
  await image("photo", "upload", x, undefined, 200, token, second.m.id);
  assert(!(await ctx(second.a.id)).signature_data_url);
  await image("signature", "upload", y, undefined, 200, token, second.m.id);
  await image("photo", "remove", undefined, "test removal", 200, token, second.m.id);
  assert(!(await ctx(second.a.id)).photo_data_url);
  await image("signature", "remove", undefined, "test removal", 200, token, second.m.id);
  await image("photo", "upload", x, undefined, 400);
  await image("photo", "upload", "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==", "bad format", 400);
  await image("signature", "upload", x.replace("png", "jpeg"), "wrong format", 400);
  await image(
    "signature",
    "upload",
    "data:image/png;base64," + Buffer.alloc(2100000).toString("base64"),
    "too big",
    400,
  );
  await image("signature", "get", undefined, undefined, 403, viewer);
  await image("signature", "upload", x, "denied", 403, cashier);
  await image("photo", "get", undefined, undefined, 404, other);
  await api("/savings/withdrawal-context", { savings_account_id: aid }, viewer, 403);
  await api("/savings/withdrawal-context", { savings_account_id: aid }, other, 404);
  await api("/members/photo/get", { id }, "", 401);
  const pdf = await api("/members/" + id + "/application-pdf");
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(pdf);
  assert.equal(doc.getPageCount(), 2);
  const streams = doc.getPage(0).node.Contents();
  const { inflateSync } = await import("node:zlib");
  const overlay = inflateSync(streams.lookup(streams.size() - 1).contents).toString();
  assert.equal(overlay.match(/ Do/g)?.length, 1);
  assert.match(overlay, /84 0 0 63 0 0 cm/);
  assert(!(await api("/members/get", { id })).member.signature_url);
  for (const search of ["Test Member 1", m.member_number, a.account_number, "9000000001"])
    assert.equal((await api("/savings/list", { search })).items[0].id, aid);
  assert.equal((await one("SELECT count(*) n FROM journal_entries")).n, 0);
  const before = await fs.readdir("uploads/members");
  await api(
    "/members/create",
    {
      full_name: "Rollback Test",
      mobile: "9000000003",
      kyc: { aadhaar_number: "000000000003" },
      photo_data_url: x,
      signature_data_url: "bad data",
    },
    token,
    400,
  );
  assert.deepEqual(await fs.readdir("uploads/members"), before);
  assert.equal((await one("SELECT count(*) n FROM members")).n, 2);
  const tx = "/savings/transaction",
    deposit = { savings_account_id: aid, txn_type: "deposit", amount: 1000, idempotency_key: uuid() };
  await api(tx, deposit, viewer, 403);
  const dep = await api(tx, deposit);
  assert.equal(dep.id, (await api(tx, deposit)).id);
  const withdraw = async (amount) => {
    const { verification_token, idempotency_key } = await ctx();
    return {
      ...deposit,
      txn_type: "withdrawal",
      amount,
      verification_token,
      idempotency_key,
      photo_verified: true,
      signature_verified: true,
    };
  };
  const stale = await withdraw(100);
  await image("signature", "upload", x, "Replacement test");
  await image("photo", "upload", y, "Replacement test");
  await api(tx, stale, token, 400);
  const req = await withdraw(700);
  await api(tx, { ...req, photo_verified: false }, token, 400);
  await api(tx, { ...req, override_approved: true }, cashier, 403);
  await api(tx, { ...req, verification_token: undefined }, token, 403);
  await api(tx, { ...req, savings_account_id: second.a.id }, token, 403);
  await api(tx, req, cashier, 403);
  await api(tx, { ...req, amount: 0 }, token, 400);
  await api(tx, { ...req, amount: 1.005 }, token, 400);
  await api(tx, { ...req, payment_mode: "transfer" }, token, 400);
  await q("UPDATE savings_accounts SET status='dormant' WHERE id=?", [aid]);
  await api(tx, req, token, 400);
  await q("UPDATE savings_accounts SET status='active' WHERE id=?", [aid]);
  await api(tx, { ...req, amount: 1100 }, token, 400);
  const otherReq = await withdraw(600);
  const results = await Promise.all([api(tx, req), api(tx, req)]);
  assert.equal(results[0].id, results[1].id);
  await api(tx, otherReq, token, 400);
  await api(tx, { ...req, amount: 200 }, token, 400);
  const race = await Promise.all([withdraw(10), withdraw(10)]);
  const responses = await Promise.all(
    race.map((data) =>
      fetch(url + tx, {
        method: "POST",
        body: JSON.stringify(data),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      }),
    ),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400]);
  await q(
    "CREATE TRIGGER simulate_failure BEFORE INSERT ON savings_withdrawal_verifications FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='test rollback'",
  );
  await api(tx, await withdraw(1), token, 500);
  await q("DROP TRIGGER simulate_failure");
  await api(tx, { ...deposit, idempotency_key: uuid(), payment_mode: "bank", amount: 10 });
  await migrateSavingsVerification();
  const pass = await api("/savings/statement", { accountId: aid });
  assert.equal(pass.account.balance, 300);
  assert.equal(pass.transactions.length, 4);
  assert.equal(
    (
      await one(
        "SELECT count(*) n FROM savings_withdrawal_verifications WHERE photo_verified=1 AND signature_verified=1 AND signature_version=2 AND photo_version=2",
      )
    ).n,
    2,
  );
  assert.equal((await one("SELECT count(*) n FROM journal_entries")).n, 4);
  assert.equal((await one("SELECT count(*) n FROM journal_lines")).n, 8);
  assert.equal((await one("SELECT SUM(credit-debit) n FROM journal_lines WHERE member_id=?", [id])).n, 300);
  assert.equal((await one("SELECT count(*) n FROM audit_logs WHERE action='withdrawal_verified'")).n, 2);
  assert.equal(
    (
      await one(
        "SELECT count(*) n FROM audit_logs WHERE concat_ws('',new_value,old_value,description) REGEXP 'base64|signatures/|members/'",
      )
    ).n,
    0,
  );
  const day = { from: today(), to: today() };
  const wallet = await api("/wallet/summary", { date: today() });
  assert.equal(wallet.balances.cash_available, 290);
  assert.equal(wallet.balances.bank_available, 10);
  assert.equal(wallet.today.net, 300);
  const trial = await api("/accounting/trial-balance", day);
  assert.equal(trial.totals.debit, 1720);
  assert.equal(trial.totals.credit, 1720);
  assert.equal(trial.totals.closing_debit, 300);
  assert.equal(trial.totals.closing_credit, 300);
  const register = await api("/collections/list", { ...day, module: "savings" });
  assert.equal(register.totals.total, 1010);
  assert.equal((await api("/collections/list", { ...day, payment_mode: "cash" })).totals.total, 1000);
  const reconciliation = await api("/collections/reconciliation/get", { collection_date: today() });
  assert.equal(reconciliation.expected.total, 1010);
  assert.equal(reconciliation.breakdown[0].count, 2);
  const summary = (await api("/savings-reports/summary", day)).summary;
  assert.equal(summary.reconciliationVariance, 0);
  assert.equal(summary.totalDeposits, 1010);
  assert.equal(summary.totalWithdrawals, 710);
  console.log(
    "PASS: media, registration, permissions, search, verification, idempotency, concurrency, rollback, passbook, GL, wallet, reconciliation and trial balance",
  );
} finally {
  server?.close();
  await pool?.end();
  assert.match(db, /^test_savings_[0-9a-f]{32}$/);
  await admin.query("DROP DATABASE " + db);
  await admin.end();
  process.chdir(os.tmpdir());
  await fs.rm(tmp, { recursive: true });
}
