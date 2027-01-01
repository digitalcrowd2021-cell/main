import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import test from 'node:test';
import express from 'express';
import { query, pool } from '../src/db.js';
import { assertPermission, requireAuth } from '../src/lib/auth.js';
import caAuditRouter from '../src/routes/ca-audit.routes.js';
import savingsReportsRouter from '../src/routes/savings-reports.routes.js';
import ucsRouter from '../src/routes/ucs.routes.js';
import memberPortalRouter from '../src/routes/member-portal.routes.js';
import publicRouter from '../src/routes/public.routes.js';
import { buildEnquiryReference, sendEnquiryEmail } from '../src/services/enquiry-mailer.js';
import { buildScheduleRows, ceilRupeePaise, fromPaise, toPaise } from '../src/services/loan-math.js';

function createTestServer({ asUser = null } = {}) {
  const app = express();
  app.use(express.json());
  if (asUser) {
    app.use((req, _res, next) => {
      req.user = asUser.user;
      req.access = asUser.access;
      next();
    });
  }
  app.use('/api/member', memberPortalRouter);
  app.use('/api', (req, res, next) => {
    if (req.user) return next();
    return requireAuth(req, res, next);
  });
  app.use('/api/ca-audit', caAuditRouter);
  app.use('/api/savings-reports', savingsReportsRouter);
  app.use('/api/ucs', ucsRouter);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: err.message });
  });
  return app;
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base);
  } finally {
    server.close();
  }
}

test('1. All journal entries are balanced (SUM(debit) == SUM(credit))', async () => {
  const unbalanced = await query(`
    SELECT je.id, je.voucher_number,
           ROUND(COALESCE(SUM(jl.debit), 0) - COALESCE(SUM(jl.credit), 0), 2) AS diff
    FROM journal_entries je
    LEFT JOIN journal_lines jl ON jl.entry_id = je.id
    GROUP BY je.id
    HAVING ABS(diff) >= 0.01
  `);
  assert.equal(unbalanced.length, 0, `Unbalanced journal entries found: ${JSON.stringify(unbalanced)}`);
});

test('2. No duplicate transaction, voucher, or loan receipt numbers', async () => {
  const dupSb = await query('SELECT txn_number, COUNT(*) c FROM savings_transactions GROUP BY txn_number HAVING c > 1');
  const dupJe = await query('SELECT voucher_number, COUNT(*) c FROM journal_entries GROUP BY voucher_number HAVING c > 1');
  const dupRcpt = await query('SELECT receipt_number, COUNT(*) c FROM loan_repayments WHERE receipt_number IS NOT NULL GROUP BY receipt_number HAVING c > 1');
  assert.equal(dupSb.length, 0);
  assert.equal(dupJe.length, 0);
  assert.equal(dupRcpt.length, 0);
});

test('3. Member-level savings reconciliation and GL 2000 reconciliation across date ranges', async () => {
  const app = createTestServer({
    asUser: {
      user: { id: 1, society_id: 1, role: 'super_admin', username: 'audit_runner' },
      access: { roles: ['super_admin'], permissions: [] },
    },
  });
  await withServer(app, async (base) => {
    for (const [from, to] of [
      ['2026-04-01', '2027-03-31'],
      ['2026-12-25', '2026-12-25'],
      ['2026-12-26', '2026-12-26'],
    ]) {
      const res = await fetch(`${base}/api/savings-reports/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.cutoffDate, to);
      assert.equal(data.summary.memberMismatchCount, 0);
      assert.ok(Math.abs(Number(data.summary.reconciliationVariance)) < 0.01);
      assert.ok(Math.abs(Number(data.summary.totalTransferIn) - Number(data.summary.totalTransferOut)) < 0.01);

      for (const m of data.memberStatements) {
        assert.ok(Number(m.opening_balance) >= 0, `Negative opening balance for ${m.account_number}`);
        const computed =
          Number(m.opening_balance) +
          Number(m.total_deposits) -
          Number(m.total_withdrawals) +
          Number(m.transfer_in) -
          Number(m.transfer_out) +
          Number(m.interest_credited) +
          Number(m.credit_adjustments) -
          Number(m.debit_adjustments);
        assert.ok(Math.abs(computed - Number(m.closing_balance)) < 0.01);
        assert.equal(m.reconciliation_status, 'matched');
        assert.ok(Math.abs(Number(m.reconciliation_diff)) < 0.01);
      }
    }
  });
});

test('4. CA & Statutory Audit Trial Balance and Balance Sheet reconcile', async () => {
  const app = createTestServer({
    asUser: {
      user: { id: 1, society_id: 1, role: 'super_admin', username: 'audit_runner' },
      access: { roles: ['super_admin'], permissions: [] },
    },
  });
  await withServer(app, async (base) => {
    const tbRes = await fetch(`${base}/api/ca-audit/trial-balance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: '2026-04-01', to: '2027-03-31', societyId: 1 }),
    });
    assert.equal(tbRes.status, 200);
    const tb = await tbRes.json();
    assert.ok(Math.abs(tb.totals.period_debit - tb.totals.period_credit) < 0.01);
    assert.ok(Math.abs(tb.totals.closing_debit - tb.totals.closing_credit) < 0.01);

    const bsRes = await fetch(`${base}/api/ca-audit/balance-sheet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ asOf: '2027-03-31', societyId: 1 }),
    });
    assert.equal(bsRes.status, 200);
    const bs = await bsRes.json();
    assert.equal(bs.totals.isBalanced, true);
    assert.ok(Math.abs(bs.totals.difference) < 0.01);
  });
});

test('5. Loan schedule math (flat & reducing, daily/weekly/monthly, ceiling EMI rounding)', () => {
  assert.equal(fromPaise(ceilRupeePaise(toPaise(121.00))), 121);
  assert.equal(fromPaise(ceilRupeePaise(toPaise(121.01))), 122);
  assert.equal(fromPaise(ceilRupeePaise(toPaise(999.99))), 1000);

  for (const interestMethod of ['flat', 'reducing']) {
    for (const frequency of ['daily', 'weekly', 'monthly']) {
      const sched = buildScheduleRows({
        principalAmount: 10000,
        annualRate: 12,
        interestMethod,
        tenureMonths: 3,
        frequency,
        startDate: '2026-04-01',
      });
      assert.ok(sched.rows.length > 0);
      assert.ok(Math.abs(sched.totalPrincipal - 10000) < 0.02, `${interestMethod}/${frequency} principal mismatch`);
      assert.ok(sched.totalInterest >= 0);
    }
  }
});

test('6. Security & RBAC enforcement (401 unauthenticated, 403 non-super-admin on UCS)', async () => {
  await withServer(createTestServer({ asUser: null }), async (base) => {
    for (const [method, path] of [
      ['POST', '/api/ca-audit/profit-loss'],
      ['POST', '/api/savings-reports/summary'],
      ['GET', '/api/ucs/overview'],
      ['GET', '/api/member/dashboard'],
    ]) {
      const r = await fetch(`${base}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(r.status, 401, `Expected 401 on ${method} ${path}, got ${r.status}`);
    }
  });

  assert.throws(
    () =>
      assertPermission(
        { access: { roles: ['staff'], permissions: ['savings:view'] } },
        'ucs',
        'view',
      ),
    (err) => err.status === 403,
  );
  assert.doesNotThrow(() =>
    assertPermission(
      { access: { roles: ['super_admin'], permissions: [] } },
      'ucs',
      'view',
    ),
  );
});

test('7. Website enquiry SMTP mailer delivers to support@unitycredit.in and rejects spam/failures', async () => {
  const received = [];
  const smtpServer = net.createServer((socket) => {
    let inData = false;
    let dataBuf = '';
    socket.write('220 localhost ESMTP\r\n');
    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        dataBuf += text;
        if (dataBuf.includes('\r\n.\r\n')) {
          received.push(dataBuf);
          inData = false;
          dataBuf = '';
          socket.write('250 2.0.0 Ok\r\n');
        }
        return;
      }
      for (const line of text.split(/\r?\n/).filter(Boolean)) {
        if (/^(EHLO|HELO)/i.test(line)) socket.write('250-localhost\r\n250 OK\r\n');
        else if (/^MAIL FROM:/i.test(line) || /^RCPT TO:/i.test(line)) socket.write('250 OK\r\n');
        else if (/^DATA$/i.test(line)) {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (/^QUIT$/i.test(line)) {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });

  await new Promise((r) => smtpServer.listen(0, '127.0.0.1', r));
  const smtpPort = smtpServer.address().port;
  try {
    const ref = buildEnquiryReference('12345678-abcd-ef01-2345-6789abcdef01');
    const result = await sendEnquiryEmail(
      {
        id: '12345678-abcd-ef01-2345-6789abcdef01',
        reference_number: ref,
        submitted_at: '28 Dec 2026, 01:55:00 pm IST',
        enquiry_type: 'contact',
        full_name: 'Test Customer',
        mobile: '+919440777484',
        email: 'customer@example.com',
        city: 'Adilabad',
        occupation: 'Trader',
        interested_service: 'General Enquiry',
        message: 'Please share membership details.',
        ip_address: '127.0.0.1',
      },
      {
        env: {
          SMTP_HOST: '127.0.0.1',
          SMTP_PORT: String(smtpPort),
          SMTP_SECURE: 'false',
          SMTP_AUTH: 'false',
          SMTP_TLS_REJECT_UNAUTHORIZED: 'false',
          SMTP_FROM: 'no-reply@unitycredit.in',
          ENQUIRY_TO_EMAIL: 'support@unitycredit.in',
        },
      },
    );
    assert.equal(result.to, 'support@unitycredit.in');
    assert.equal(received.length, 1);
    const rawEmail = received[0];
    assert.match(rawEmail, /To: support@unitycredit\.in/i);
    assert.match(rawEmail, /Reply-To: customer@example\.com/i);
    assert.match(rawEmail, /Subject: .*New[_ ]Website[_ ]Enquiry/i);
    assert.match(rawEmail, new RegExp(ref));
    assert.match(rawEmail, /Test Customer/);
    assert.match(rawEmail, /Please share membership details\./);

    await assert.rejects(
      () =>
        sendEnquiryEmail(
          { reference_number: ref, enquiry_type: 'contact', full_name: 'A', mobile: '9999999999' },
          { env: {} },
        ),
      (err) => err.status === 503,
    );

    const app = express();
    app.use(express.json());
    app.use('/api/public', publicRouter);
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.message }));
    await withServer(app, async (base) => {
      const spamRes = await fetch(`${base}/api/public/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiry_type: 'contact',
          full_name: 'Spam Bot',
          mobile: '9999999999',
          website: 'https://spam.example.com',
          privacy_consent: true,
        }),
      });
      assert.equal(spamRes.status, 400);
    });
  } finally {
    smtpServer.close();
  }
});

test.after(async () => {
  await pool.end();
});
