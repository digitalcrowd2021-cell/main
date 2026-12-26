import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { badRequest } from './http.js';

const SERVER_ROOT = path.resolve(import.meta.dirname, '..', '..');
const ADS_DIR = path.join(SERVER_ROOT, 'uploads', 'advertisements');
const ADS_THUMB_DIR = path.join(ADS_DIR, '.thumbs');

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 2 * 1024 * 1024; // 2 MB strict limit

export async function saveAdvertisementImageBuffer(inputBuffer) {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw badRequest('Uploaded advertisement image is empty');
  }
  if (inputBuffer.length > MAX_INPUT_BYTES) {
    throw badRequest('Advertisement image must be 2 MB or smaller');
  }

  let fullBuf;
  let thumbBuf;
  try {
    const decoder = sharp(inputBuffer, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const meta = await decoder.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format || '') || (meta.pages && meta.pages > 1)) {
      throw badRequest('Only static JPG, JPEG, PNG, and WebP images are supported');
    }
    if (!meta.width || !meta.height || meta.width < 10 || meta.height < 10) {
      throw badRequest('Advertisement image dimensions are invalid');
    }

    fullBuf = await sharp(inputBuffer, { limitInputPixels: 24_000_000 })
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();

    thumbBuf = await sharp(inputBuffer, { limitInputPixels: 24_000_000 })
      .rotate()
      .resize(360, 200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (err) {
    if (err?.status && err?.message) throw err;
    throw badRequest('Invalid or corrupted image file contents');
  }

  await fs.mkdir(ADS_DIR, { recursive: true, mode: 0o755 });
  await fs.mkdir(ADS_THUMB_DIR, { recursive: true, mode: 0o755 });

  const id = randomUUID();
  const imageFile = `${id}.webp`;
  const thumbFile = `${id}_thumb.webp`;

  await fs.writeFile(path.join(ADS_DIR, imageFile), fullBuf, { flag: 'wx', mode: 0o644 });
  await fs.writeFile(path.join(ADS_THUMB_DIR, thumbFile), thumbBuf, { flag: 'wx', mode: 0o644 });

  return { imageFile, thumbFile };
}

export async function saveAdvertisementImage(dataUrl) {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) throw badRequest('Uploaded file must be a valid image data URL');
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME.has(mime)) {
    throw badRequest('Only JPG, JPEG, PNG, and WebP images are supported');
  }
  const inputBuffer = Buffer.from(match[2], 'base64');
  return saveAdvertisementImageBuffer(inputBuffer);
}

export async function readAdvertisementImageBuffer(fileName, isThumb = false) {
  if (!fileName) return null;
  const safeName = path.basename(String(fileName));
  const dir = isThumb ? ADS_THUMB_DIR : ADS_DIR;
  try {
    return await fs.readFile(path.join(dir, safeName));
  } catch {
    return null;
  }
}

export async function deleteAdvertisementImageFiles(imageFile, thumbFile) {
  if (imageFile) {
    await fs.rm(path.join(ADS_DIR, path.basename(String(imageFile))), { force: true }).catch(() => {});
  }
  if (thumbFile) {
    await fs.rm(path.join(ADS_THUMB_DIR, path.basename(String(thumbFile))), { force: true }).catch(() => {});
  }
}
