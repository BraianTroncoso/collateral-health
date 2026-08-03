import { asset, type Asset } from './asset.js';
import { compare, decimal, format, isDecimal, type Decimal } from './decimal.js';
import { InvalidPriceError } from './errors.js';

/**
 * How much of the quote asset one unit of the base asset is worth.
 *
 * Prices are an input, not something this library discovers. A caller reading a feed, a caller
 * replaying a historical rate, and a test all supply the same shape, which is what keeps the
 * computation pure and reproducible.
 */
export type Price = {
  readonly rate: Decimal;
  readonly base: Asset;
  readonly quote: Asset;
};

export function price(rate: string, pair: { base: string; quote: string }): Price {
  if (!isDecimal(rate)) {
    throw new InvalidPriceError(`"${rate}" is not a rate`);
  }

  const value = decimal(rate);

  if (compare(value, decimal('0')) <= 0) {
    throw new InvalidPriceError(
      `A price must be above zero, got ${rate}. A zero or negative quote is a broken feed rather than a market.`,
    );
  }

  return { rate: value, base: asset(pair.base), quote: asset(pair.quote) };
}

export function formatPrice(value: Price): string {
  return `${format(value.rate)} ${value.quote}/${value.base}`;
}
