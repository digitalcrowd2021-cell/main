import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { badRequest } from './http.js';

const SERVER_ROOT = path.resolve(import.meta.dirname, '..', '..');
const GALLERY_DIR = path.join(SERVER_ROOT, 'uploads', 'gallery');
const GALLERY_THUMB_DIR = path.join(GALLERY_DIR, '.thumbs');

export const GALLERY_CATEGORIES = [
  'Grand Opening Ceremony',
  'Society Office',
  'Board Meetings',
  'Member Meetings',
  'Community Activities',
  'Society Events',
  'Staff & Team',
  'Special Occasions',
];

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

export async function saveGalleryPhoto(dataUrl) {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) throw badRequest('Uploaded file must be a valid image data URL');
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME.has(mime)) {
    throw badRequest('Only JPEG, PNG, and WebP images are supported');
  }

  const inputBuffer = Buffer.from(match[2], 'base64');
  if (inputBuffer.length === 0) throw badRequest('Uploaded image is empty');
  if (inputBuffer.length > MAX_INPUT_BYTES) {
    throw badRequest('Each image must be 8 MB or smaller');
  }

  let fullBuf;
  let thumbBuf;
  try {
    const decoder = sharp(inputBuffer, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const meta = await decoder.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format || '') || (meta.pages && meta.pages > 1)) {
      throw new Error('Unsupported or animated image');
    }

    fullBuf = await sharp(inputBuffer, { limitInputPixels: 24_000_000 })
      .rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();

    thumbBuf = await sharp(inputBuffer, { limitInputPixels: 24_000_000 })
      .rotate()
      .resize(480, 360, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw badRequest('Invalid or corrupted image file contents');
  }

  await fs.mkdir(GALLERY_DIR, { recursive: true, mode: 0o755 });
  await fs.mkdir(GALLERY_THUMB_DIR, { recursive: true, mode: 0o755 });

  const id = randomUUID();
  const imageFile = `${id}.webp`;
  const thumbFile = `${id}_thumb.webp`;

  await fs.writeFile(path.join(GALLERY_DIR, imageFile), fullBuf, { flag: 'wx', mode: 0o644 });
  await fs.writeFile(path.join(GALLERY_THUMB_DIR, thumbFile), thumbBuf, { flag: 'wx', mode: 0o644 });

  return { imageFile, thumbFile };
}

export async function readGalleryPhotoBuffer(fileName, isThumb = false) {
  if (!fileName) return null;
  const safeName = path.basename(String(fileName));
  const dir = isThumb ? GALLERY_THUMB_DIR : GALLERY_DIR;
  try {
    return await fs.readFile(path.join(dir, safeName));
  } catch {
    return null;
  }
}

export async function deleteGalleryPhotoFiles(imageFile, thumbFile) {
  if (imageFile) {
    await fs.rm(path.join(GALLERY_DIR, path.basename(String(imageFile))), { force: true }).catch(() => {});
  }
  if (thumbFile) {
    await fs.rm(path.join(GALLERY_THUMB_DIR, path.basename(String(thumbFile))), { force: true }).catch(() => {});
  }
}
