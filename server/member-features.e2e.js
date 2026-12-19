// Start the production UI on 127.0.0.1:5189 with API_URL=http://127.0.0.1:5190/api.
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createFixture } from './test-support/member-fixture.js';
import { config } from './src/config.js';
import { PDFDocument } from 'pdf-lib';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(
  process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH) : 'playwright'
);
const base = 'http://127.0.0.1:5190';
config.corsOrigins = [base];
const f = await createFixture(5190, { memberFeatures: true });
let browser;
let page;
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
  const [sender, receiver] = f.accounts;
  const { db } = f;
  const { hashMpin } = await import('./src/lib/mpin.js');
  const { ensureMemberIdCard, buildIdCardPayload } = await import('./src/services/id-cards.js');
  for (const { id } of f.accounts) await db.transaction((tx) => ensureMemberIdCard(tx, null, id));
  const card = await buildIdCardPayload(receiver.id);
  await db.execute('INSERT INTO member_mpin (id,member_id,mpin_hash) VALUES (UUID(),?,?)', [
    sender.id,
    await hashMpin('736294'),
  ]);
  await db.execute(
    "INSERT INTO savings_accounts (id,member_id,account_number,opened_date,status) VALUES (UUID(),?,'SAV-987654',CURDATE(),'active')",
    [receiver.id],
  );

  page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => console.log('Page error', e.message.slice(0, 180)));
  page.on('response', (res) => {
    if (res.status() >= 400) console.log(res.status(), new URL(res.url()).pathname.slice(0, 100));
  });
  const go = (path) => page.goto(base + path, { waitUntil: 'domcontentloaded' });
  const button = (name) => page.getByRole('button', { name, exact: true });
  await go('/member/login');
  await page.locator('#mobile-input').waitFor();
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [412, 915],
    [430, 1150],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    const sizes = await page.evaluate(() => {
      const el = document.querySelector('.member-login');
      el.scrollTop = 0;
      return [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        el.scrollWidth,
        el.clientHeight,
        el.scrollHeight,
      ];
    });
    assert.deepEqual(sizes.slice(0, 4), [width, height, width, height]);
    if (height === 1150) assert.equal(sizes[4], height);
    await page.locator('form:visible button[type=submit]').scrollIntoViewIfNeeded();
  }
  const password = page.locator('#password-input');
  const top = (await password.boundingBox()).y;
  await button('Next scheme').last().click();
  await page.waitForTimeout(650);
  assert.equal((await password.boundingBox()).y, top);
  await password.focus();
  await page.setViewportSize({ width: 390, height: 300 });
  await page.waitForTimeout(250);
  const rect = await password.boundingBox();
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 300);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#mobile-input').fill(sender.mobile);
  await password.fill(f.password);
  await page.locator('form:visible button[type=submit]').click();
  await page.waitForURL(base + '/member/dashboard');
  console.log('PASS mobile viewport, promo movement, reduced keyboard viewport, password login');

  await go('/member/fund-transfer');
  await button('Accept Terms & Privacy Notice').click();
  await page.getByRole('tab', { name: 'Scan & Pay' }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'member.png',
    mimeType: 'image/png',
    buffer: Buffer.from(card.card.qr_data_url.split(',')[1], 'base64'),
  });
  const choice = page.getByLabel('Recipient savings account');
  await choice.waitFor();
  assert.equal(await choice.locator('option').count(), 2);
  await choice.selectOption({ index: 1 });
  const selected = await choice.inputValue();
  assert.equal(await page.getByPlaceholder('0.00').isDisabled(), true);
  await page.getByRole('checkbox', { name: /I confirm/ }).check();
  await page.getByPlaceholder('0.00').fill('125');
  await button('Review Transfer Summary').click();
  await page.getByPlaceholder('••••••').fill('736294');
  assert.equal((await db.queryOne('SELECT COUNT(*) n FROM fund_transfers')).n, 0);
  const sent = page.waitForResponse((res) => res.url().endsWith('/transfer/execute'));
  await page.getByRole('button', { name: /Confirm & Send/ }).click();
  assert.equal((await sent).status(), 200);
  assert.equal(
    (
      await db.queryOne(
        "SELECT receiver_account_id FROM fund_transfers WHERE status='SUCCESS' AND transfer_source='qr'",
      )
    ).receiver_account_id,
    selected,
  );
  console.log('PASS gallery scan of ID card, account selection, recipient confirmation, MPIN and posting');

  await go('/member/id-card');
  await page.getByLabel('Print sides').selectOption('back');
  const single = page.waitForEvent('download');
  await button('Download ID Card as PDF').click();
  const downloaded = await PDFDocument.load(await readFile(await (await single).path()));
  assert.equal(downloaded.getPageCount(), 1);
  assert.equal(((downloaded.getPage(0).getWidth() * 25.4) / 72).toFixed(2), '85.35');
  await page.getByLabel('Print sides').selectOption('front');
  const front = page.waitForResponse((res) => res.url().includes('/id-card/pdf?mode=print&sides=front'));
  await button('Print ID Card').click();
  assert.equal((await front).status(), 200);
  await page.locator('iframe.id-print-card').waitFor({ state: 'attached' });
  console.log('PASS single card side selector, download, physical width and print handoff');

  await page.setViewportSize({ width: 1280, height: 850 });
  const auth = await page.request.post(base + '/api/auth/login', {
    data: { email: f.email, password: f.password },
  });
  assert.equal(auth.status(), 200);
  assert.ok((await page.context().cookies()).some(c => c.name === 'cs_staff_rt' && c.httpOnly));
  await go('/members/new');
  const state = page.getByRole('combobox', { name: 'State / Union Territory' });
  const district = page.getByRole('combobox', { name: 'District' });
  await state.click();
  await page.getByPlaceholder('Search State / Union Territory').fill('telan');
  await page.getByRole('option', { name: 'Telangana' }).click();
  await district.click();
  await page.getByPlaceholder('Search District').fill('Hyder');
  await page.getByRole('option', { name: 'Hyderabad' }).click();
  await state.click();
  await page.getByRole('option', { name: 'Kerala' }).click();
  assert.match(await district.innerText(), /Select District/);
  await district.click();
  assert.equal(await page.getByRole('option', { name: 'Hyderabad' }).count(), 0);
  await page.getByRole('option', { name: 'Kollam' }).click();
  const intro = page.getByLabel(/Search introducer/);
  await intro.fill('987654');
  await page.getByRole('option', { name: /Test Member 1.*987654/ }).click();
  assert.match(await intro.inputValue(), /Test Member 1/);
  await intro.click();
  await page.getByRole('option', { name: 'No Introducer' }).click();
  assert.equal(await intro.inputValue(), '');
  console.log('PASS state search, district dependency/reset, introducer lookup and clearing');

  await db.execute("UPDATE members SET state='Previous State', district='Previous District' WHERE id=?", [
    sender.id,
  ]);
  await db.execute("INSERT INTO member_kyc (id,member_id,aadhaar_number) VALUES (UUID(),?,'999999998888')", [
    sender.id,
  ]);
  await go('/members/' + sender.id);
  await page.getByRole('tab', { name: 'Edit Member' }).click();
  assert.match(await state.innerText(), /Previous State/);
  assert.match(await district.innerText(), /Previous District/);
  await intro.click();
  await page.getByRole('option', { name: /Test Member 1/ }).waitFor();
  assert.equal(await page.getByRole('option', { name: /Test Member 0/ }).count(), 0);
  await page.getByRole('option', { name: /Test Member 1/ }).click();
  await button('Save changes').click();
  await page.getByText('Member updated', { exact: true }).first().waitFor();
  await page.reload();
  await page.getByText('Test Member 1 (TEST-1)', { exact: true }).waitFor();
  const updated = await db.queryOne('SELECT introducer_id,district FROM members WHERE id=?', [sender.id]);
  assert.equal(updated.introducer_id, receiver.id);
  assert.equal(updated.district, 'Previous District');
  console.log('PASS real edit form, self exclusion, persisted introducer on profile and retained legacy district');

  await go('/members');
  await button('Print ID Cards').click();
  const modal = page.getByRole('dialog');
  await button('Other layouts').click();
  await button('Custom').click();
  await page.getByLabel('Custom cards per page').fill('11');
  await modal.getByRole('alert').waitFor();
  await button('1 card').click();
  const picker = modal.locator('input[aria-label^="Search member"]');
  for (const member of ['0', '1']) {
    await picker.fill('TEST-' + member);
    await modal.getByRole('option', { name: new RegExp('Test Member ' + member) }).click();
  }
  await picker.press('Escape');
  await modal.getByText('2 selected · 4 pages · 2 sheets').waitFor();
  await button('Preview PDF').click();
  await modal.locator('canvas:visible').waitFor();
  await modal.getByRole('button', { name: 'Next', exact: true }).click();
  await modal.getByText('Page 2 of 4').waitFor();
  await modal.locator('canvas:visible').waitFor();
  const download = page.waitForEvent('download');
  await button('Download PDF').click();
  assert.equal((await download).suggestedFilename(), 'Unity_ID_Cards_A4.pdf');
  const printed = page.waitForResponse((res) => res.url().endsWith('/id-cards/pdf'));
  await modal.getByRole('button', { name: 'Print ID Cards' }).click();
  assert.equal((await printed).status(), 200);
  await page.locator('iframe.id-print-a4').waitFor({ state: 'attached' });
  await page.setViewportSize({ width: 360, height: 640 });
  await button('Remove TEST-0').click();
  await modal.getByText(/1 selected · 2 pages · 1 sheet/).waitFor();
  assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await button('Cancel').click();
  console.log(
    'PASS print dialog, custom limit, multi-select, PDF.js preview, navigation, download, print handoff and mobile removal',
  );
} catch (error) {
  if (page) console.error((await page.locator('body').innerText()).slice(-840));
  throw error;
} finally {
  await browser?.close();
  await f.close();
}
