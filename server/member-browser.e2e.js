// Start the production UI on loopback port 5189 before running this test.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createFixture } from './test-support/member-fixture.js';
import { config } from './src/config.js';
const { chromium } = await import(
  process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH) : 'playwright'
);
const base = 'http://localhost:5190';
config.corsOrigins = [base];
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
const fixture = await createFixture(5190, { memberFeatures: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
page.setDefaultTimeout(15000);
const now = Date.now;
let offset = 0;
Date.now = () => now() + offset;
let rotations = 0;
page.on('request', (r) => {
  if (r.url().endsWith('/member-auth/refresh')) rotations++;
});
page.on('pageerror', (e) => console.error(e.name, e.message.slice(0, 120)));
const login = async () => {
  await page.locator('#desktop-mobile-input').fill(fixture.accounts[0].mobile);
  await page.locator('#desktop-login-password').fill(fixture.password);
  await page.locator('form:visible button[type=submit]').click();
};
const dashboard = async () => {
  await page.waitForURL(base + '/member/dashboard');
  await page.locator('[aria-label="Sign out"]:visible').waitFor();
};
try {
  await page.goto(base + '/member/login');
  const field = page.locator('#desktop-login-password');
  await field.waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const position = await field.boundingBox();
  await page.getByRole('button', { name: 'Next scheme' }).first().click();
  await page.waitForTimeout(650);
  assert.deepEqual(await field.boundingBox(), position);
  console.log('PASS desktop login stays in place during scheme change');
  const deposits = page.waitForResponse(res => res.url().endsWith('/api/member/deposits'));
  await login();
  await dashboard();
  assert.equal((await deposits).status(), 200);
  assert.ok(
    await page.evaluate(
      () =>
        !localStorage.getItem('cs.member.token') &&
        !localStorage.getItem('cs.member.refresh') &&
        !document.cookie.includes('cs_member_rt'),
    ),
  );
  console.log('PASS password login, dashboard and storage');
  await page.goto(base + '/member/login');
  await dashboard();
  assert.equal(rotations, 1);
  console.log('PASS reopen login URL and restore via cookie plus device key');
  await page.route('**/api/member-auth/challenge', (route) => route.abort('internetdisconnected'));
  await page.reload();
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await page.unroute('**/api/member-auth/challenge');
  await page.getByRole('button', { name: 'Retry' }).click();
  await dashboard();
  console.log('PASS simulated connection interruption and retry');
  await page.route('**/api/member-auth/refresh', (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await page.getByRole('button', { name: 'Retry' }).waitFor();
  await page.unroute('**/api/member-auth/refresh');
  await page.getByRole('button', { name: 'Retry' }).click();
  await dashboard();
  console.log('PASS simulated service failure and retry');
  await page.waitForLoadState('networkidle');
  const before = rotations;
  offset = 901000;
  let expiredReads = 0;
  page.on('response', (r) => {
    if (r.status() === 401 && r.url().includes('/api/member/')) expiredReads++;
  });
  const retry = page.waitForResponse((r) => r.url().endsWith('/member/mpin/status') && r.ok());
  await page.locator('a[href="/member/fund-transfer"]:visible').first().click();
  await retry;
  await page.waitForLoadState('networkidle');
  assert.equal(rotations - before, 1);
  assert.ok(expiredReads >= 3);
  console.log('PASS one rotation for concurrent expired GETs', expiredReads);
  await page.locator('a[href="/member/settings"]:visible').first().click();
  await page.locator('#cur').fill(fixture.password);
  await page.locator('#new').fill(crypto.randomUUID());
  let submissions = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/member-auth/change-password')) submissions++;
  });
  offset += 901000;
  const renewed = page.waitForResponse((r) => r.url().endsWith('/member-auth/refresh') && r.ok());
  await page.getByRole('button', { name: 'Update password' }).click();
  await renewed;
  await page.waitForLoadState('networkidle');
  assert.equal(submissions, 1);
  console.log('PASS expired POST renewed session without resubmitting');
  await page.locator('[aria-label="Sign out"]:visible').click();
  await page.locator('#desktop-mobile-input').waitFor();
  await page.goto(base + '/member/dashboard');
  await page.locator('#desktop-mobile-input').waitFor();
  assert.ok(!(await page.context().cookies()).some((c) => c.name === 'cs_member_rt'));
  console.log('PASS logout and protected deep link');
  offset = 0;
  await page.goto(base + '/member/login');
  await login();
  await dashboard();
  await page.evaluate(() => localStorage.setItem('cs.member.activity', String(Date.now() - 301000)));
  await page.locator('#desktop-mobile-input').waitFor();
  console.log('PASS simulated five-minute password-only inactivity');
} catch (err) {
  console.error('Page:', page.url(), (await page.locator('body').innerText()).slice(0, 230));
  throw err;
} finally {
  Date.now = now;
  await browser.close();
  await fixture.close();
}
