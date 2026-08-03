import { describe, expect, it } from 'vitest';

import { compare, decimal, format, isZero, movePointLeft, multiply } from '../src/decimal.js';

describe('decimal', () => {
  describe('parsing', () => {
    it('reads a whole number', () => {
      expect(decimal('30000')).toEqual({ units: 30000n, scale: 0 });
    });

    it('reads a fractional number', () => {
      expect(decimal('0.65')).toEqual({ units: 65n, scale: 2 });
    });

    it('reads a negative number', () => {
      expect(decimal('-0.05')).toEqual({ units: -5n, scale: 2 });
    });

    it('reads an amount with more precision than any fiat currency', () => {
      expect(decimal('0.00000001')).toEqual({ units: 1n, scale: 8 });
    });

    it.each(['', ' ', '1 ', 'abc', '1.2.3', '1.', '.5', '1e3', '0x10', '--1'])(
      'rejects %o',
      (text) => {
        expect(() => decimal(text)).toThrow(TypeError);
      },
    );
  });

  describe('multiplication', () => {
    it('is exact where binary floating point is not', () => {
      // 0.1 * 0.2 === 0.020000000000000004 in IEEE-754.
      expect(format(multiply(decimal('0.1'), decimal('0.2')))).toBe('0.02');
    });

    it('values a balance at a price', () => {
      expect(format(multiply(decimal('2'), decimal('30000')))).toBe('60000');
    });

    it('applies a ratio', () => {
      expect(format(multiply(decimal('60000'), decimal('0.65')))).toBe('39000');
    });

    it('keeps every digit of a long product', () => {
      expect(format(multiply(decimal('0.00000001'), decimal('0.00000001')))).toBe(
        '0.0000000000000001',
      );
    });
  });

  describe('comparison', () => {
    it('sees through trailing zeros', () => {
      expect(compare(decimal('30000'), decimal('30000.00'))).toBe(0);
    });

    it('orders values held at different scales', () => {
      expect(compare(decimal('30000.01'), decimal('30000'))).toBe(1);
      expect(compare(decimal('29999.99'), decimal('30000'))).toBe(-1);
    });

    it('separates values that differ in the last available digit', () => {
      expect(compare(decimal('0.00000001'), decimal('0.00000002'))).toBe(-1);
    });

    it('orders negative values', () => {
      expect(compare(decimal('-1'), decimal('0'))).toBe(-1);
    });
  });

  describe('formatting', () => {
    it('drops trailing zeros', () => {
      expect(format(decimal('30000.00'))).toBe('30000');
    });

    it('keeps significant decimals', () => {
      expect(format(decimal('30000.50'))).toBe('30000.5');
    });

    it('renders a zero product without a sign', () => {
      expect(format(multiply(decimal('0'), decimal('0.5')))).toBe('0');
    });

    it('renders a negative fraction', () => {
      expect(format(decimal('-0.05'))).toBe('-0.05');
    });
  });

  describe('moving the point', () => {
    it('turns a percentage into a fraction without dividing', () => {
      expect(format(movePointLeft(decimal('65'), 2))).toBe('0.65');
    });

    it('keeps every digit of a value that already has decimals', () => {
      expect(format(movePointLeft(decimal('12.5'), 2))).toBe('0.125');
    });
  });

  describe('isZero', () => {
    it('holds regardless of scale', () => {
      expect(isZero(decimal('0.0000'))).toBe(true);
      expect(isZero(decimal('0.0001'))).toBe(false);
    });
  });
});
