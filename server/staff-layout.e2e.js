import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { seedDeposits } from './test-support/deposit-fixture.js';
// Run with the production UI listening on loopback 5189.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { config } from './src/config.js';
import { createFixture } from './test-support/member-fixture.js';

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH) : 'playwright');
const base = 'http://127.0.0.1:5190';
config.corsOrigins = [base];
const f = await createFixture(5190, { memberFeatures: true });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  context.setDefaultTimeout(15000);
  const page = await context.newPage();
  const { monthly, society } = await seedDeposits(f);
  const actor = await f.db.queryOne('SELECT id FROM users LIMIT 1');
  const heads = await f.db.query('SELECT id FROM account_heads WHERE society_id=? ORDER BY code LIMIT 2',[society]);
  const vouchers = Array.from({length:305}, (_,i) => [randomUUID(),society,'LAYOUT-'+String(i).padStart(4,'0'),actor.id]);
  await f.db.execute(`INSERT INTO journal_entries (id,society_id,voucher_number,entry_date,module,amount,created_by)
    VALUES ${vouchers.map(() => "(?,?,?,CURDATE(),'manual',10,?)").join(',')}`, vouchers.flat());
  const lines = vouchers.flatMap(([id]) => [[id,heads[0].id,10,0],[id,heads[1].id,0,10]]);
  await f.db.execute(`INSERT INTO journal_lines (id,entry_id,account_id,debit,credit)
    VALUES ${lines.map(() => '(UUID(),?,?,?,?)').join(',')}`, lines.flat());
  const auth = await context.request.post(base + '/api/auth/login', {data:{email:f.email,password:f.password}});
  assert.equal(auth.status(),200);
  const failures = [];
  for (const path of ['/accounting','/collections/reconciliation','/correction-centre','/dashboard',
    '/deposits/'+monthly,'/loans/overdue','/notifications','/reports/deposits','/reports/loans','/accounting/journal']) {
    await page.goto(base + path, { waitUntil:'domcontentloaded' });
    await page.locator('main h1, main h2').first().waitFor();
    if (path === '/accounting/journal') await page.getByText(/305 vouchers/).waitFor();
    for (const width of [390,320,1366]) {
      await page.setViewportSize({width,height:844});
      await page.waitForTimeout(350);
      const result = await page.evaluate(() => {
        const extra = document.documentElement.scrollWidth - innerWidth;
        const nodes = [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1);
        return {extra, cause:nodes.slice(0,3).map(el=>el.tagName+'.'+String(el.className).slice(0,60)).join(' ')};
      });
      if (result.extra) {
        console.log('WIDTH',path.slice(0,22),width,result.extra,result.cause);
        failures.push(path);
      }
    }
    console.log('Checked',path);
  }
  const shown = new Set();
  for (let i=0;i<4;i++) {
    if (i) await page.getByRole('button',{name:'Next',exact:true}).click();
    const numbers = await page.getByText(/^LAYOUT-\d+$/).allTextContents();
    assert.equal(numbers.length,i===3 ? 5 : 100);
    for (const n of numbers) shown.add(n);
  }
  assert.equal(shown.size,305);
  async function verifyExports(expected) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Excel/CSV', exact: true }).click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'day-book.csv');
    const csv = await readFile(await download.path(), 'utf8');
    const rows = csv.trim().split(/\r?\n/).slice(1);
    assert.equal(rows.length, expected.size * 2);
    assert.deepEqual(new Set(rows.map(row => row.split(',')[1])), expected);
    for (const index of [-1,-2]) {
      assert.equal(rows.reduce((sum,row) => sum + Number(row.split(',').at(index)), 0), expected.size * 10);
    }
    const popup = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Print / PDF', exact: true }).click();
    const preview = await popup;
    await preview.locator('tbody tr').first().waitFor();
    const printed = (await preview.locator('body').innerText()).match(/LAYOUT-\d+/g) ?? [];
    assert.equal(printed.length, expected.size * 2);
    assert.deepEqual(new Set(printed), expected);
    await preview.close();
    console.log('PASS CSV totals and print preview', expected.size);
  }
  await verifyExports(shown);
  await page.getByPlaceholder('Search voucher or narration').fill('LAYOUT-0304');
  await page.getByText(/^1 vouchers /).waitFor();
  await page.getByText('LAYOUT-0304',{exact:true}).waitFor();
  await page.setViewportSize({width:390,height:844});
  await verifyExports(new Set(['LAYOUT-0304']));
  console.log('PASS journal pagination and search');
  assert.equal(failures.length,0);
} finally {
  await browser?.close();
  await f.close();
}
