import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import fs from 'fs/promises';
import path from 'path';
import { badRequest } from './http.js';

/**
 * Member profile photos and specimen signatures live on the API server's disk,
 * never in a public folder — they are only ever handed out through authenticated endpoints.
 */
const SERVER_ROOT = path.resolve(import.meta.dirname, '..', '..');
const UPLOAD_DIR = path.join(SERVER_ROOT, 'uploads', 'members');
const THUMB_DIR = path.join(UPLOAD_DIR, '.thumbs');
const SIGNATURE_DIR = path.join(SERVER_ROOT, 'uploads', 'signatures');
const LEGACY_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'members');
const LEGACY_SIGNATURE_DIR = path.resolve(process.cwd(), 'uploads', 'signatures');
const THUMB_MEMORY_CACHE = new Map();
const MAX_THUMB_CACHE = 500;

const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const SIGNATURE_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
};

const MAX_BYTES = 2 * 1024 * 1024;

async function saveImageToDir(dir, prefix, allowedMap, memberId, dataUrl) {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) throw badRequest('Image must be a valid base64 data URL');
  const [, mime, base64] = match;
  const ext = allowedMap[mime.toLowerCase()];
  if (!Object.hasOwn(allowedMap, mime.toLowerCase())) throw badRequest('Only JPG, JPEG or PNG images are supported');

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) throw badRequest('The uploaded image is empty');
  if (buffer.length > MAX_BYTES) throw badRequest('Image must be 2 MB or smaller');
  let image;
  try {
    const decoder = sharp(buffer, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const meta = await decoder.metadata();
    if (meta.format !== (ext === 'jpg' ? 'jpeg' : ext) || meta.pages > 1) throw new Error();
    image = await decoder.rotate().resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
      .toFormat(meta.format, { quality: 95 }).toBuffer();
  } catch {
    throw badRequest('Invalid or corrupted image file contents');
  }
  if (image.length > MAX_BYTES) throw badRequest('Please crop to a smaller image');
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const fileName = randomUUID() + '.' + ext;
  await fs.writeFile(path.join(dir, fileName), image, { flag: 'wx', mode: 0o600 });
  return `${prefix}/${fileName}`;
}

async function readFileFromDirs(dirs, fileName) {
  for (const dir of dirs) {
    if (!dir) continue;
    try {
      return await fs.readFile(path.join(dir, fileName));
    } catch {
      // Try next candidate directory (supports files saved under legacy cwd).
    }
  }
  return null;
}

async function readImageFromDir(dirs, storedPath, allowedMap) {
  if (!storedPath) return null;
  const fileName = path.basename(String(storedPath));
  const ext = path.extname(fileName).slice(1).toLowerCase();
  const mime = Object.keys(allowedMap).find((m) => allowedMap[m] === ext);
  if (!mime) return null;
  const buffer = await readFileFromDirs(dirs, fileName);
  if (!buffer) return null;
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

async function deleteImageFromDir(dirs, storedPath) {
  if (!storedPath) return;
  const fileName = path.basename(String(storedPath));
  for (const dir of dirs) {
    if (!dir) continue;
    await fs.rm(path.join(dir, fileName), { force: true }).catch(() => {});
  }
}

function setThumbMemoryCache(key, value) {
  if (THUMB_MEMORY_CACHE.has(key)) THUMB_MEMORY_CACHE.delete(key);
  THUMB_MEMORY_CACHE.set(key, value);
  if (THUMB_MEMORY_CACHE.size > MAX_THUMB_CACHE) {
    const oldestKey = THUMB_MEMORY_CACHE.keys().next().value;
    if (oldestKey) THUMB_MEMORY_CACHE.delete(oldestKey);
  }
}

export async function saveMemberPhoto(memberId, dataUrl) {
  return saveImageToDir(UPLOAD_DIR, 'members', MIME_EXT, memberId, dataUrl);
}

export async function readMemberPhoto(photoPath) {
  return readImageFromDir([UPLOAD_DIR, LEGACY_UPLOAD_DIR], photoPath, MIME_EXT);
}

export async function readMemberPhotoThumbnail(photoPath, size = 80) {
  if (!photoPath) return null;
  const fileName = path.basename(String(photoPath));
  const ext = path.extname(fileName).slice(1).toLowerCase();
  if (!Object.values(MIME_EXT).includes(ext)) return null;

  const safeSize = Math.max(40, Math.min(200, Number(size) || 80));
  const cacheKey = `${fileName}:${safeSize}`;
  if (THUMB_MEMORY_CACHE.has(cacheKey)) {
    const hit = THUMB_MEMORY_CACHE.get(cacheKey);
    setThumbMemoryCache(cacheKey, hit);
    return hit;
  }

  const thumbFileName = `${path.basename(fileName, path.extname(fileName))}_${safeSize}.webp`;
  const thumbFilePath = path.join(THUMB_DIR, thumbFileName);
  try {
    const cachedBuf = await fs.readFile(thumbFilePath);
    const dataUrl = `data:image/webp;base64,${cachedBuf.toString('base64')}`;
    setThumbMemoryCache(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    // Thumbnail not yet generated on disk.
  }

  const sourceBuf = await readFileFromDirs([UPLOAD_DIR, LEGACY_UPLOAD_DIR], fileName);
  if (!sourceBuf) return null;

  try {
    const thumbBuf = await sharp(sourceBuf, { limitInputPixels: 24_000_000, failOn: 'warning' })
      .rotate()
      .resize(safeSize, safeSize, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
    await fs.mkdir(THUMB_DIR, { recursive: true, mode: 0o700 });
    await fs.writeFile(thumbFilePath, thumbBuf, { mode: 0o600 }).catch(() => {});
    const dataUrl = `data:image/webp;base64,${thumbBuf.toString('base64')}`;
    setThumbMemoryCache(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

export async function deleteMemberPhoto(photoPath) {
  if (photoPath) {
    const fileName = path.basename(String(photoPath));
    const base = path.basename(fileName, path.extname(fileName));
    for (const key of Array.from(THUMB_MEMORY_CACHE.keys())) {
      if (key.startsWith(`${fileName}:`)) THUMB_MEMORY_CACHE.delete(key);
    }
    try {
      const files = await fs.readdir(THUMB_DIR);
      await Promise.all(
        files
          .filter((f) => f.startsWith(`${base}_`))
          .map((f) => fs.rm(path.join(THUMB_DIR, f), { force: true }).catch(() => {})),
      );
    } catch {
      // Ignore if thumbnail directory does not exist yet.
    }
  }
  return deleteImageFromDir([UPLOAD_DIR, LEGACY_UPLOAD_DIR], photoPath);
}

export async function saveMemberSignature(memberId, dataUrl) {
  return saveImageToDir(SIGNATURE_DIR, 'signatures', SIGNATURE_MIME_EXT, memberId, dataUrl);
}

export async function readMemberSignature(sigPath) {
  return readImageFromDir([SIGNATURE_DIR, LEGACY_SIGNATURE_DIR], sigPath, SIGNATURE_MIME_EXT);
}

export async function deleteMemberSignature(sigPath) {
  return deleteImageFromDir([SIGNATURE_DIR, LEGACY_SIGNATURE_DIR], sigPath);
}
