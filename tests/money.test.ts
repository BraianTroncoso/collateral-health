import { describe, expect, it } from 'vitest';

import { InvalidAmountError, InvalidAssetError } from '../src/errors.js';
import { formatMoney, money } from '../src/money.js';

describe('money', () => {
  it('pairs an exact amount with the asset it is denominated in', () => {
    const balance = money('2', 'BTC');

    expect(formatMoney(balance)).toBe('2 BTC');
    expect(balance.asset).toBe('BTC');
  });

  it('accepts zero, which is what a fully repaid loan looks like', () => {
    expect(formatMoney(money('0', 'USDC'))).toBe('0 USDC');
  });

  it('keeps precision down to the smallest unit an asset has', () => {
    expect(formatMoney(money('0.00000001', 'BTC'))).toBe('0.00000001 BTC');
  });

  it('rejects a negative amount, since neither a balance nor a loan can be negative', () => {
    expect(() => money('-1', 'BTC')).toThrow(InvalidAmountError);
  });

  it('rejects an amount that is not a number', () => {
    expect(() => money('one', 'BTC')).toThrow(InvalidAmountError);
  });

  it('rejects a blank asset', () => {
    expect(() => money('1', '  ')).toThrow(InvalidAssetError);
  });
});
