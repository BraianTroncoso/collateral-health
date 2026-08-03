/**
 * Exact decimal arithmetic.
 *
 * Every rule in this domain turns on "at or above", so a comparison that is wrong in the last bit
 * is a margin call that is wrong at the threshold, and the threshold is exactly where this code
 * gets used. Binary floating point cannot represent 0.1, so it is not an option.
 *
 * A value is an integer number of units at a known scale: `0.65` is 65 units at scale 2. The domain
 * only ever needs to multiply and to compare. Multiplying adds the scales, which is always exact,
 * and comparing lines the scales up, which is also exact. Nothing here divides, so nothing here
 * rounds.
 */
export type Decimal = {
  readonly units: bigint;
  readonly scale: number;
};

const DECIMAL = /^-?\d+(\.\d+)?$/;

export function isDecimal(text: string): boolean {
  return DECIMAL.test(text);
}

export function decimal(text: string): Decimal {
  if (!isDecimal(text)) {
    throw new TypeError(`"${text}" is not a decimal number`);
  }

  const [integerPart = '', fractionPart = ''] = text.split('.');

  return {
    units: BigInt(integerPart + fractionPart),
    scale: fractionPart.length,
  };
}

export function multiply(left: Decimal, right: Decimal): Decimal {
  return {
    units: left.units * right.units,
    scale: left.scale + right.scale,
  };
}

export function compare(left: Decimal, right: Decimal): -1 | 0 | 1 {
  const scale = Math.max(left.scale, right.scale);
  const leftUnits = atScale(left, scale);
  const rightUnits = atScale(right, scale);

  if (leftUnits < rightUnits) return -1;
  if (leftUnits > rightUnits) return 1;
  return 0;
}

/** Exact, because it only moves the decimal point: 50 becomes 0.50 rather than being divided. */
export function movePointLeft(value: Decimal, places: number): Decimal {
  return {
    units: value.units,
    scale: value.scale + places,
  };
}

export function isZero(value: Decimal): boolean {
  return value.units === 0n;
}

export function isNegative(value: Decimal): boolean {
  return value.units < 0n;
}

/** Renders the value without trailing zeros, so `30000.00` and `30000` read the same. */
export function format(value: Decimal): string {
  const negative = isNegative(value);
  const digits = (negative ? -value.units : value.units).toString().padStart(value.scale + 1, '0');

  const boundary = digits.length - value.scale;
  const integerPart = digits.slice(0, boundary);
  const fractionPart = digits.slice(boundary).replace(/0+$/, '');
  const sign = negative ? '-' : '';

  return fractionPart === '' ? `${sign}${integerPart}` : `${sign}${integerPart}.${fractionPart}`;
}

function atScale(value: Decimal, scale: number): bigint {
  return value.units * 10n ** BigInt(scale - value.scale);
}
