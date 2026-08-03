import { describe, expect, it } from 'vitest';

import { format } from '../src/decimal.js';
import { InvalidLtvError } from '../src/errors.js';
import { asFraction, formatLtv, ltv, ltvSchedule } from '../src/ltv.js';

describe('ltv', () => {
  it('is written as a percentage and applied as a fraction', () => {
    expect(format(asFraction(ltv('65')))).toBe('0.65');
  });

  it('supports a fractional percentage', () => {
    expect(format(asFraction(ltv('12.5')))).toBe('0.125');
  });

  it('renders the way the business writes it', () => {
    expect(formatLtv(ltv('50'))).toBe('50%');
  });

  it('rejects a negative percentage', () => {
    expect(() => ltv('-1')).toThrow(InvalidLtvError);
  });

  it('rejects a percentage that is not a number', () => {
    expect(() => ltv('half')).toThrow(InvalidLtvError);
  });
});

describe('ltvSchedule', () => {
  const schedule = (initial: string, maintenance: string, liquidation: string) =>
    ltvSchedule({
      initial: ltv(initial),
      maintenance: ltv(maintenance),
      liquidation: ltv(liquidation),
    });

  it('accepts an increasing schedule', () => {
    expect(() => schedule('50', '65', '80')).not.toThrow();
  });

  it('accepts equal ltvs, which the domain explicitly allows', () => {
    expect(() => schedule('80', '80', '80')).not.toThrow();
  });

  it('rejects a maintenance ltv below the initial one', () => {
    expect(() => schedule('65', '50', '80')).toThrow(InvalidLtvError);
  });

  it('rejects a liquidation ltv below the maintenance one', () => {
    expect(() => schedule('50', '80', '65')).toThrow(InvalidLtvError);
  });
});
