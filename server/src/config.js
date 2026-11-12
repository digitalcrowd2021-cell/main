import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(dirname, '..', '.env') });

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
    secret: process.env.JWT_SECRET || 'change-me-to-a-long-random-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  corsOrigins: (
    process.env.CORS_ORIGIN ||
    'http://localhost:8080,http://localhost:5173,https://unitycredit.in,https://www.unitycredit.in'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
