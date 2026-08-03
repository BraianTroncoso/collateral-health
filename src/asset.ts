import { InvalidAssetError } from './errors.js';

/**
 * The symbol an amount is denominated in, such as `BTC` or `USDC`.
 *
 * The library never needs to know an asset's decimals or its network, because amounts carry their
 * own precision and prices carry their own conversion. All it needs is identity: two amounts are
 * comparable when their assets match.
 */
export type Asset = string;

export function asset(symbol: string): Asset {
  const trimmed = symbol.trim();

  if (trimmed === '') {
    throw new InvalidAssetError('An asset symbol cannot be blank');
  }

  return trimmed;
}
