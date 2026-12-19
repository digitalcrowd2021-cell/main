// Run against the loopback production build on 5189 with the disposable member fixture.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { config } from './src/config.js';
import { createFixture } from './test-support/member-fixture.js';
import { seedDeposits } from './test-support/deposit-fixture.js';

const { chromium } = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH) : 'playwright');
const base = 'http://127.0.0.1:5190';
config.corsOrigins = [base];
const f = await createFixture(5190, { memberFeatures: true });
let browser;
try {
  await seedDeposits(f);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  for (const [width, height] of [[320, 568], [390, 844], [1366, 860]]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: width < 600, hasTouch: width < 600 });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message.slice(0, 150)));
    await page.goto(base + '/member/login', { waitUntil: 'domcontentloaded' });
    await page.locator('#mobile-input:visible, #desktop-mobile-input:visible').fill(f.accounts[0].mobile);
    await page.locator('#password-input:visible, #desktop-login-password:visible').fill(f.password);
    await page.locator('form:visible button[type=submit]').click();
    await page.waitForURL(base + '/member/dashboard');
    await page.locator('a[href="/member/rd"]:visible').last().click();
    await page.getByText('101 of 120 installments paid', { exact: true }).waitFor();
    for (const label of ['Recurring Deposit', 'Daily Deposit', 'Fixed Deposit', 'Weekly installment', 'Monthly installment']) {
      await page.getByText(new RegExp('^' + label + '$', 'i')).filter({ visible: true }).first().waitFor();
    }
    const activity = page.locator('details').filter({ hasText: 'Account activity (104)' });
    await activity.locator('summary').click();
    await activity.getByText(/deposit · revised/i).waitFor();
    await activity.getByText(/installment · reversed/i).waitFor();
    await activity.getByRole('button', { name: 'Show earlier transactions' }).click();
    assert.equal(await activity.locator('li').count(), 30);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log('PASS deposit portal', width, height);
    await page.close();
  }
} finally {
  await browser?.close();
  await f.close();
}
