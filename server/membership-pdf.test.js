import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { PDFDocument, PDFRawStream } from 'pdf-lib';
import { renderMembershipApplicationPdf } from './src/services/membership-application-pdf.js';

const template = await fs.readFile(new URL('./assets/Membership Form.pdf', import.meta.url));
for (const format of ['png', 'jpeg', 'webp', null]) {
  test('Application with photo format ' + format, async (t) => {
    const file = randomUUID() + '.' + format;
    if (format) {
      await fs.mkdir('uploads/members', { recursive: true });
      const target = 'uploads/members/' + file;
      await sharp({ create: { width: 300, height: 400, channels: 3, background: '#284594' } })
        .toFormat(format).toFile(target);
      t.after(() => fs.unlink(target));
    }
    const { pdfBytes } = await renderMembershipApplicationPdf(template, {
      member: {
        full_name: 'Sample Applicant With An Especially Long Family Name Repeated For Testing',
        address: 'Building ' + 'W'.repeat(150),
        photo_url: format && 'members/' + file,
      },
      shareCapital: {},
      membershipFee: format ? { amount: 275.50 } : null,
    });
    const doc = await PDFDocument.load(pdfBytes);
    assert.equal(doc.getPageCount(), 2);
    for (const page of doc.getPages()) {
      assert.ok(Math.abs(page.getWidth() - 595.28) < 1);
      assert.ok(Math.abs(page.getHeight() - 841.89) < 1);
    }
    for (const [, stream] of doc.context.enumerateIndirectObjects()) {
      if (stream instanceof PDFRawStream && String(stream.dict).includes('/FlateDecode')) {
        inflateSync(stream.contents);
      }
    }
    const contents = doc.getPage(0).node.Contents();
    const overlay = inflateSync(contents.lookup(contents.size() - 1).contents).toString();
    assert.equal(overlay.includes(Buffer.from('275.50').toString('hex').toUpperCase()), !!format);
    assert.equal(overlay.includes(' Do'), !!format);
    if (format) assert.match(overlay, /52.5 0 0 70 0 0 cm/);
    assert.ok(overlay.includes('2E2E2E'));
  });
}
