import crypto from 'node:crypto';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dirname, '..', '.env') });

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be set (min 16 chars) in production.');
  }
  jwtSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[security] JWT_SECRET not set in server/.env; using ephemeral random secret for this process.');
}

const memberSecret =
  process.env.MEMBER_JWT_SECRET ||
  crypto.createHmac('sha256', jwtSecret).update('unity-credit-member-jwt').digest('hex');

export const config = {
  port: Number(process.env.PORT || 4000),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'cooperative_society',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
  },
  jwt: {
    secret: jwtSecret,
    memberSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  corsOrigins: (
    process.env.CORS_ORIGIN ||
    'http://localhost:8080,http://localhost:5173,https://unitycredit.in,https://www.unitycredit.in,https://unity.digitalcrowdtech.in'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
