import { describe, expect, it } from 'vitest';

import { InvalidAssetError, InvalidPriceError } from '../src/errors.js';
import { formatPrice, price } from '../src/price.js';

describe('price', () => {
  it('quotes one asset in terms of another', () => {
    expect(formatPrice(price('30000', { base: 'BTC', quote: 'USDC' }))).toBe('30000 USDC/BTC');
  });

  it('allows an asset to be quoted in itself, so a stablecoin loan needs no conversion', () => {
    expect(formatPrice(price('1', { base: 'USDC', quote: 'USDC' }))).toBe('1 USDC/USDC');
  });

  it('rejects a rate of zero, which is a broken feed rather than a market', () => {
    expect(() => price('0', { base: 'BTC', quote: 'USDC' })).toThrow(InvalidPriceError);
  });

  it('rejects a negative rate', () => {
    expect(() => price('-1', { base: 'BTC', quote: 'USDC' })).toThrow(InvalidPriceError);
  });

  it('rejects a rate that is not a number', () => {
    expect(() => price('cheap', { base: 'BTC', quote: 'USDC' })).toThrow(InvalidPriceError);
  });

  it('rejects a blank asset', () => {
    expect(() => price('1', { base: '', quote: 'USDC' })).toThrow(InvalidAssetError);
  });
});
