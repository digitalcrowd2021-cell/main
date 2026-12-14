import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import fs from 'fs/promises';
import path from 'path';
import { badRequest } from './http.js';

/**
 * Member profile photos and specimen signatures live on the API server's disk,
 * never in a public folder — they are only ever handed out through authenticated endpoints.
 */
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'members');
const SIGNATURE_DIR = path.resolve(process.cwd(), 'uploads', 'signatures');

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

async function readImageFromDir(dir, storedPath, allowedMap) {
  if (!storedPath) return null;
  const fileName = path.basename(String(storedPath));
  const ext = path.extname(fileName).slice(1).toLowerCase();
  const mime = Object.keys(allowedMap).find((m) => allowedMap[m] === ext);
  if (!mime) return null;
  try {
    const buffer = await fs.readFile(path.join(dir, fileName));
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

async function deleteImageFromDir(dir, storedPath) {
  if (!storedPath) return;
  const fileName = path.basename(String(storedPath));
  await fs.rm(path.join(dir, fileName), { force: true });
}

export async function saveMemberPhoto(memberId, dataUrl) {
  return saveImageToDir(UPLOAD_DIR, 'members', MIME_EXT, memberId, dataUrl);
}

export async function readMemberPhoto(photoPath) {
  return readImageFromDir(UPLOAD_DIR, photoPath, MIME_EXT);
}

export async function deleteMemberPhoto(photoPath) {
  return deleteImageFromDir(UPLOAD_DIR, photoPath);
}

export async function saveMemberSignature(memberId, dataUrl) {
  return saveImageToDir(SIGNATURE_DIR, 'signatures', SIGNATURE_MIME_EXT, memberId, dataUrl);
}

export async function readMemberSignature(sigPath) {
  return readImageFromDir(SIGNATURE_DIR, sigPath, SIGNATURE_MIME_EXT);
}

export async function deleteMemberSignature(sigPath) {
  return deleteImageFromDir(SIGNATURE_DIR, sigPath);
}
