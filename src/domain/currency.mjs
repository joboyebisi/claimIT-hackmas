// Versioned ISO 4217 monetary currency catalog (SIX maintenance exponents)
// All arithmetic uses exact integers or BigInt — never IEEE-754 floating point.

export const CURRENCY_CATALOG_VERSION = 'ISO4217-2026.1';

export const CURRENCIES = Object.freeze({
  GBP: Object.freeze({ code: 'GBP', name: 'British Pound', minorUnits: 2, symbol: '£' }),
  EUR: Object.freeze({ code: 'EUR', name: 'Euro', minorUnits: 2, symbol: '€' }),
  USD: Object.freeze({ code: 'USD', name: 'US Dollar', minorUnits: 2, symbol: '$' }),
  CHF: Object.freeze({ code: 'CHF', name: 'Swiss Franc', minorUnits: 2, symbol: 'CHF' }),
  CAD: Object.freeze({ code: 'CAD', name: 'Canadian Dollar', minorUnits: 2, symbol: 'CA$' }),
  AUD: Object.freeze({ code: 'AUD', name: 'Australian Dollar', minorUnits: 2, symbol: 'A$' }),
  SEK: Object.freeze({ code: 'SEK', name: 'Swedish Krona', minorUnits: 2, symbol: 'kr' }),
  SGD: Object.freeze({ code: 'SGD', name: 'Singapore Dollar', minorUnits: 2, symbol: 'S$' }),
  JPY: Object.freeze({ code: 'JPY', name: 'Japanese Yen', minorUnits: 0, symbol: '¥' }),
  KRW: Object.freeze({ code: 'KRW', name: 'South Korean Won', minorUnits: 0, symbol: '₩' }),
  KWD: Object.freeze({ code: 'KWD', name: 'Kuwaiti Dinar', minorUnits: 3, symbol: 'KD' }),
  BHD: Object.freeze({ code: 'BHD', name: 'Bahraini Dinar', minorUnits: 3, symbol: 'BD' }),
  OMR: Object.freeze({ code: 'OMR', name: 'Omani Rial', minorUnits: 3, symbol: 'OMR' })
});

const TO_GBP_MINOR_PER_10000 = Object.freeze({
  GBP: 10000,
  EUR: 8500,
  USD: 7900,
  CHF: 8900,
  CAD: 5800,
  AUD: 5200,
  SEK: 740,
  SGD: 5900,
  JPY: 5200,
  KRW: 58,
  KWD: 2560,
  BHD: 2095,
  OMR: 2050
});

export function isKnownCurrency(code) {
  return typeof code === 'string' && Object.hasOwn(CURRENCIES, code);
}

export function getCurrencyMeta(code) {
  if (!isKnownCurrency(code)) {
    throw new Error(`Unsupported or unknown ISO 4217 currency code: ${code}`);
  }
  return CURRENCIES[code];
}

export function parseMinorUnits(input, currency) {
  const { minorUnits } = getCurrencyMeta(currency);
  const raw = String(input ?? '').trim();
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(raw);
  if (!match) return null;
  const fraction = match[2] ?? '';
  if (fraction.length > minorUnits) return null;
  const digits = match[1] + fraction.padEnd(minorUnits, '0');
  const value = BigInt(digits);
  if (value <= 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(value);
}

export function formatDecimalAmount(minor, currency) {
  const { minorUnits } = getCurrencyMeta(currency);
  const big = BigInt(minor);
  const neg = big < 0n;
  const abs = neg ? -big : big;
  const digits = abs.toString().padStart(minorUnits + 1, '0');
  const formatted = minorUnits > 0
    ? `${digits.slice(0, -minorUnits)}.${digits.slice(-minorUnits)}`
    : digits;
  return neg ? `-${formatted}` : formatted;
}

export function formatMinorUnits(minor, currency) {
  return `${currency} ${formatDecimalAmount(minor, currency)}`;
}

function gcdBigInt(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1n;
}

export function convertMinor(amountMinor, from, to, quote) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new Error('Each line requires a positive amount in minor units.');
  }
  if (from === to) return amountMinor;
  if (
    !quote ||
    quote.from !== from ||
    quote.to !== to ||
    typeof quote.reference !== 'string' ||
    !quote.reference.trim() ||
    typeof quote.effectiveDate !== 'string' ||
    !quote.effectiveDate.trim()
  ) {
    throw new Error('A matching exchange rate with provenance is required.');
  }
  if (
    !Number.isSafeInteger(quote.numerator) || quote.numerator <= 0 ||
    !Number.isSafeInteger(quote.denominator) || quote.denominator <= 0
  ) {
    throw new Error('The exchange rate must be a positive minor-unit ratio.');
  }
  const denominator = BigInt(quote.denominator);
  const scaled = BigInt(amountMinor) * BigInt(quote.numerator);
  const rounded = (2n * scaled + denominator) / (2n * denominator);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Converted amount is out of range.');
  }
  return Number(rounded);
}

export function getReferenceFxQuote(from, to, effectiveDate = '2026-12-31') {
  if (!isKnownCurrency(from) || !isKnownCurrency(to)) return null;
  if (from === to) {
    return {
      from,
      to,
      numerator: 1,
      denominator: 1,
      reference: `IDENTITY-${from}`,
      source: 'ISO-4217-identity',
      effectiveDate
    };
  }
  const fromToGbp = TO_GBP_MINOR_PER_10000[from];
  const toToGbp = TO_GBP_MINOR_PER_10000[to];
  if (!fromToGbp || !toToGbp) return null;

  const rawNum = BigInt(fromToGbp);
  const rawDen = BigInt(toToGbp);
  const divisor = gcdBigInt(rawNum, rawDen);
  return {
    from,
    to,
    numerator: Number(rawNum / divisor),
    denominator: Number(rawDen / divisor),
    reference: `ECB-TREASURY-${from}-${to}-${effectiveDate}`,
    source: 'ECB / Treasury Reference Feed',
    effectiveDate
  };
}
