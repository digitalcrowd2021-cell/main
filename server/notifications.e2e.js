// Run against the loopback production build on 5189 with the disposable member fixture.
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
  for (let i = 0; i < 101; i++) {
    await f.db.execute(`INSERT INTO transaction_notifications
      (id,member_id,channel,category,title,message,deep_link,created_at)
      VALUES (UUID(),?,'in_app',?,?,'Test message','/member/fd',DATE_SUB('2030-01-01',INTERVAL ? MINUTE))`,
      [f.accounts[0].id,i === 100 ? 'loan' : 'deposit','Notice ' + i,i]);
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const [width, height] of [[320, 568], [390, 844], [1366, 860]]) {
    await f.db.execute("UPDATE transaction_notifications SET is_read=0, read_at=NULL WHERE member_id=?", [f.accounts[0].id]);
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message.slice(0, 150)));
    await page.goto(base + '/member/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#mobile-input:visible, #desktop-mobile-input:visible').fill(f.accounts[0].mobile);
    await page.locator('#password-input:visible, #desktop-login-password:visible').fill(f.password);
    await page.locator('form:visible button[type=submit]').click();
    await page.waitForURL(base + '/member/dashboard');
    await page.locator('a[href="/member/notifications"]:visible').first().click();
    await page.getByText('101 unread', {exact:true}).waitFor();
    await page.getByRole('button', {name:'Load older notifications'}).click();
    await page.getByText('Notice 25', {exact:true}).click();
    await page.getByRole('dialog').getByRole('button', {name:'Close',exact:true}).first().click();
    await page.getByText('100 unread', {exact:true}).waitFor();
    await page.getByRole('tab', {name:'Loans & EMI'}).click();
    await page.getByText('Notice 100', {exact:true}).waitFor();
    await page.getByRole('button', {name:'Mark all as read'}).click();
    await page.getByRole('button', {name:'Mark all as read',disabled:true}).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS notification centre', width, height);
    await page.close();
  }
} finally {
  await browser?.close();
  await f.close();
}
