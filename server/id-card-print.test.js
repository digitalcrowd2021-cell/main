import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { PDFDocument, PDFName, decodePDFRawStream } from 'pdf-lib';
import { generateIdCardPdfBuffer, generateIdCardSheets, sheetPosition } from './src/lib/id-card-pdf.js';

const payload = (i) => ({
  member: {
    full_name: 'Test Member ' + i,
    member_number: 'TEST-' + i,
    status: 'active',
    joined_date: '2026-01-01',
  },
  society: { name: 'Unity Test', address: 'Sample address' },
  card: {
    card_version: 1,
    verification_url: 'https://unitycredit.in/verify/member/abcdefghijklmnopqrstuvwxyz0123456789_' + i,
  },
});
const asMm = (points) => (points * 25.4) / 72;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.0001, actual + ' != ' + expected);
const streamText = (stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');

test('single-card media boxes are exact for every side selection', async () => {
  for (const side of ['front', 'back', 'both']) {
    const pdf = await PDFDocument.load(await generateIdCardPdfBuffer(payload(1), side));
    assert.equal(pdf.getPageCount(), side === 'both' ? 2 : 1);
    for (const page of pdf.getPages()) {
      near(asMm(page.getWidth()), 85.35);
      near(asMm(page.getHeight()), 53.98);
    }
    assert.equal(pdf.catalog.getViewerPreferences().getPrintScaling(), 'None');
  }
});

test('bulk fronts preserve the logo, stamp, photograph and signature', async () => {
  const example = payload(1);
  const photo = await sharp({ create: { width: 350, height: 450, channels: 3, background: '#216587' } })
    .jpeg()
    .toBuffer();
  example.member.photo_data_url = 'data:image/jpeg;base64,' + photo.toString('base64');
  example.member.signature_data_url = example.member.photo_data_url;
  const pdf = await PDFDocument.load(
    await generateIdCardSheets([1], () => example, {
      perPage: 1,
      sides: 'front',
      guides: false,
      flip: 'long',
    }),
  );
  const objects = pdf.getPage(0).node.Resources().lookup(PDFName.of('XObject'));
  const images = objects
    .lookup(objects.keys()[0])
    .dict.lookup(PDFName.of('Resources'))
    .lookup(PDFName.of('XObject'));
  // Front embeds 4 images: society logo, society stamp, member photograph, member signature
  assert.equal(images.keys().length, 4);
  for (const key of images.keys()) assert.ok(images.lookup(key).getContentsSize() > 0);
});

test('all 1–10 layouts stay in the print area with space for crop marks', () => {
  for (let n = 1; n <= 10; n++) {
    for (let i = 0; i < n; i++) {
      const { x, y } = sheetPosition(n, i);
      assert.ok(asMm(x) >= 7.2 && asMm(x) + 85.35 <= 210 - 7.2);
      assert.ok(asMm(y) >= 7.2 && asMm(y) + 53.98 <= 297 - 7.2);
      for (let j = 0; j < i; j++) {
        const prev = sheetPosition(n, j);
        assert.ok(asMm(Math.abs(prev.x - x)) > 85.35 + 2.4 || asMm(Math.abs(prev.y - y)) > 53.98 + 2.4);
      }
    }
  }
  for (const n of [0, 2.5, 11]) assert.throws(() => sheetPosition(n, 0));
});

test('actual A4 page streams contain unscaled cards, embedded QR images and aligned partial sheets', async () => {
  for (const [sides, flip, perPage, guides] of [
    ['both', 'long', 10, true],
    ['both', 'short', 5, false],
    ['front', 'long', 2, false],
    ['back', 'long', 3, true],
  ]) {
    const ids = Array.from({ length: perPage + 1 }, (_, i) => i + 1);
    const doc = await PDFDocument.load(await generateIdCardSheets(ids, payload, { sides, flip, perPage, guides }));
    const step = sides === 'both' ? 2 : 1;
    assert.equal(doc.getPageCount(), step * 2);
    const origins = [];
    for (const [idx, page] of doc.getPages().entries()) {
      near(asMm(page.getWidth()), 210);
      near(asMm(page.getHeight()), 297);
      const back = sides === 'back' || (sides === 'both' && idx % 2 === 1);
      const objects = page.node.Resources().lookup(PDFName.of('XObject'));
      const count = idx < step ? perPage : 1;
      assert.equal(objects.keys().length, count);
      const text = streamText(page.node.Contents().lookup(0));
      assert.equal(text.includes(' l\n'), guides);
      const positions = [...text.matchAll(/1 0 0 1 ([.\d]+) ([.\d]+) cm\n1 0 0 1 0 0 cm/g)].filter(
        (m) => Number(m[1]) && Number(m[2]),
      );
      assert.equal(positions.length, count);
      for (const [index, key] of objects.keys().entries()) {
        const form = objects.lookup(key);
        const box = form.dict
          .lookup(PDFName.of('BBox'))
          .asArray()
          .map((n) => n.asNumber());
        near(asMm(box[2]), 85.35);
        near(asMm(box[3]), 53.98);
        const code = Buffer.from('TEST-' + ids[Math.floor(idx / step) * perPage + index]).toString('hex');
        assert.ok(
          streamText(form)
            .toLowerCase()
            .includes('<' + code + '>'),
        );
        if (back) {
          const images = form.dict.lookup(PDFName.of('Resources')).lookup(PDFName.of('XObject'));
          assert.equal(images.keys().length, 1);
          assert.ok(images.lookup(images.keys()[0]).getContentsSize() > 100);
        }
        const [x, y] = positions[index].slice(1).map(Number).map(asMm);
        if (!back) origins[index] = { x, y };
        if (back && step === 2) {
          near(flip === 'long' ? 210 - x - 85.35 : x, origins[index].x);
          near(flip === 'short' ? 297 - y - 53.98 : y, origins[index].y);
        }
      }
    }
  }
});
