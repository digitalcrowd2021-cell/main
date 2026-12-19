import { v4 as uuid } from 'uuid';

export const newId = () => uuid();

/** Round to 2 decimals the way numeric(18,2) did. */
export const money = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const num = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};



export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export const nowUtc = () => new Date().toISOString().slice(0, 19).replace('T', ' ');

/** Add whole months to an ISO date string, clamping the day like Postgres does. */
export function addMonths(isoDate, months) {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}


export const dateOnly = (value) => (value ? String(value).slice(0, 10) : value);




export const blank = (value) => value === undefined || value === null || value === '';


export const orNull = (value) => (blank(value) ? null : value);



/** MySQL JSON columns come back as objects already; normalise anyway. */
export function parseJson(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}



export const toJson = (value) => (value === undefined || value === null ? null : JSON.stringify(value));


/** cash_or_bank_code() from the old Postgres schema. Non-cash digital/bank modes route to 1010 (Bank Account). */
export const cashOrBankCode = (mode) => {
  const m = String(mode || '').toLowerCase();
  return ['bank', 'upi', 'neft', 'rtgs', 'imps', 'cheque', 'online'].includes(m) ? '1010' : '1000';
};



/** Deposit liability head code by product type: 2100 FD, 2200 RD, 2300 DD. */
export const depositLiabilityCode = (type) => {
  if (type === 'fixed') return '2100';
  if (type === 'recurring') return '2200';
  if (type === 'daily') return '2300';
  throw new Error(`Unsupported deposit product type: ${type}`);
};



export const clientIp = (req) =>
  req.headers['cf-connecting-ip']?.toString().trim() ||
  req.ip ||
  req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
  req.socket?.remoteAddress ||
  null;




  