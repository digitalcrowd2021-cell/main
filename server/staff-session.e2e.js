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
  const other = await context.newPage();
  const signOut = tab => tab.getByRole('button', { name: 'Sign out', exact: true }).first();
  const refresh = [];
  context.on('response', response => {
    if (response.url().endsWith('/auth/refresh')) refresh.push(response.status());
  });
  // Wait for the auth component's mount effect before filling controlled inputs.
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/auth/signup-open') && response.ok()),
    page.goto(base + '/auth?redirect=%2Faccounting', { waitUntil: 'domcontentloaded' }),
  ]);
  await page.locator('#email').fill(f.email);
  await page.locator('#password').fill(f.password);
  await page.locator('form button[type=submit]').click();
  await signOut(page).waitFor();
  assert.ok((await context.cookies()).some(c => c.name === 'cs_staff_rt' && c.httpOnly));
  assert.equal(await page.evaluate(() => localStorage.getItem('cs.auth.token') || localStorage.getItem('cs.auth.refresh')), null);
  await Promise.all([page.reload({ waitUntil: 'domcontentloaded' }), other.goto(base + '/accounting', { waitUntil: 'domcontentloaded' })]);
  await Promise.all([signOut(page).waitFor(), signOut(other).waitFor()]);
  assert.ok(refresh.length >= 2 && refresh.every(status => status === 200), JSON.stringify(refresh));
  console.log('PASS staff login, reload and concurrent tabs');
  await signOut(page).click();
  await Promise.all([page.waitForURL('**/auth*'), other.waitForURL('**/auth*')]);
  assert.ok(!(await context.cookies()).some(c => c.name === 'cs_staff_rt'));
  await other.goto(base + '/accounting', { waitUntil: 'domcontentloaded' });
  await other.locator('#email').waitFor();
  console.log('PASS logout clears both tabs and prevents restoration');
} finally {
  await browser?.close();
  await f.close();
}
