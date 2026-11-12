import fs from 'fs/promises';
import path from 'path';
import { badRequest } from './http.js';

/**
 * Member profile photos live on the API server's disk, never in a public
 * folder — they are only ever handed out through an authenticated endpoint.
 */
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'members');

const MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_BYTES = 1_500_000;

export async function saveMemberPhoto(memberId, dataUrl) {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!match) throw badRequest('Photo must be a base64 data URL');
  const [, mime, base64] = match;
  const ext = MIME_EXT[mime.toLowerCase()];
  if (!ext) throw badRequest('Only JPEG, PNG or WebP images are supported');

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) throw badRequest('The uploaded image is empty');
  if (buffer.length > MAX_BYTES) throw badRequest('Image is too large — please use a smaller photo');

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  // One file per member; overwriting replaces the previous photo.
  for (const candidate of Object.values(MIME_EXT)) {
    if (candidate !== ext) await fs.rm(path.join(UPLOAD_DIR, `${memberId}.${candidate}`), { force: true });
  }
  const fileName = `${memberId}.${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, fileName), buffer);
  return `members/${fileName}`;
}

export async function readMemberPhoto(photoPath) {
  if (!photoPath) return null;
  const fileName = path.basename(String(photoPath));
  const ext = path.extname(fileName).slice(1).toLowerCase();
  const mime = Object.keys(MIME_EXT).find((m) => MIME_EXT[m] === ext) ?? 'image/jpeg';
  try {
    const buffer = await fs.readFile(path.join(UPLOAD_DIR, fileName));
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function deleteMemberPhoto(photoPath) {
  if (!photoPath) return;
  const fileName = path.basename(String(photoPath));
  await fs.rm(path.join(UPLOAD_DIR, fileName), { force: true });
}
