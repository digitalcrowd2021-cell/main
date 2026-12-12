const UNITS = [
  'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n) {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u > 0 ? `${TENS[t]}-${UNITS[u]}` : TENS[t];
}

function intToIndianWords(num) {
  if (num === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(num / 10_000_000);
  if (crore > 0) parts.push(`${crore >= 100 ? intToIndianWords(crore) : twoDigits(crore)} Crore`);
  const lakh = Math.floor((num % 10_000_000) / 100_000);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  const thousand = Math.floor((num % 100_000) / 1000);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  const hundred = Math.floor((num % 1000) / 100);
  if (hundred > 0) parts.push(`${UNITS[hundred]} Hundred`);
  const rem = num % 100;
  if (rem > 0) parts.push(twoDigits(rem));
  return parts.join(' ');
}

function toPaiseSafe(value) {
  if (value === null || value === undefined || value === '') return 0n;
  const raw = String(value).replace(/,/g, '').trim();
  if (!raw || raw === '-' || raw === '.') return 0n;
  const neg = raw.startsWith('-');
  const clean = raw.replace(/[^0-9.]/g, '');
  if (!clean) return 0n;
  const [whole = '0', frac = ''] = clean.split('.');
  const fracPadded = `${frac}000`;
  let paise = BigInt(whole || '0') * 100n + BigInt(fracPadded.slice(0, 2) || '0');
  if (Number(fracPadded[2] || '0') >= 5) paise += 1n;
  return neg ? -paise : paise;
}

/**
 * Convert numeric INR amount into Indian currency words using exact integer paise arithmetic.
 * Examples:
 *  - 10 -> "Rupees Ten Only."
 *  - 9884.93 -> "Rupees Nine Thousand Eight Hundred Eighty-Four and Ninety-Three Paise Only."
 */
export function amountInWords(value) {
  const paiseSigned = toPaiseSafe(value);
  const negative = paiseSigned < 0n;
  const abs = negative ? -paiseSigned : paiseSigned;
  const rupees = Number(abs / 100n);
  const paise = Number(abs % 100n);

  const prefix = negative ? 'Minus ' : '';
  const rupeePart = `${prefix}Rupees ${intToIndianWords(rupees)}`;
  return paise > 0
    ? `${rupeePart} and ${twoDigits(paise)} Paise Only.`
    : `${rupeePart} Only.`;
}
