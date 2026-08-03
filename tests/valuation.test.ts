import { describe, expect, it } from 'vitest';

import { AssetMismatchError } from '../src/errors.js';
import { ltv, ltvSchedule } from '../src/ltv.js';
import { formatMoney, money } from '../src/money.js';
import { price } from '../src/price.js';
import { valuate } from '../src/valuation.js';

const btcAgainstUsdc = (options: {
  balance: string;
  rate: string;
  requirement: string;
  ltvs: [string, string, string];
}) => {
  const [initial, maintenance, liquidation] = options.ltvs;

  return valuate({
    collateral: money(options.balance, 'BTC'),
    requirement: money(options.requirement, 'USDC'),
    price: price(options.rate, { base: 'BTC', quote: 'USDC' }),
    ltvs: ltvSchedule({
      initial: ltv(initial),
      maintenance: ltv(maintenance),
      liquidation: ltv(liquidation),
    }),
  });
};

const bandOf = (requirement: string, ltvs: [string, string, string] = ['50', '65', '80']) =>
  btcAgainstUsdc({ balance: '2', rate: '30000', requirement, ltvs }).band;

describe('valuation', () => {
  it('derives the limits in the brief worked example', () => {
    const { collateralValue, limits } = btcAgainstUsdc({
      balance: '2',
      rate: '30000',
      requirement: '42000',
      ltvs: ['50', '65', '80'],
    });

    expect(formatMoney(collateralValue)).toBe('60000 USDC');
    expect(formatMoney(limits.initial)).toBe('30000 USDC');
    expect(formatMoney(limits.maintenance)).toBe('39000 USDC');
    expect(formatMoney(limits.liquidation)).toBe('48000 USDC');
  });

  it('expresses limits in the asset the requirement is denominated in', () => {
    const { limits } = btcAgainstUsdc({
      balance: '2',
      rate: '30000',
      requirement: '42000',
      ltvs: ['50', '65', '80'],
    });

    expect(limits.initial.asset).toBe('USDC');
  });

  it('loses nothing to rounding on a fractional balance and ratio', () => {
    const { collateralValue, limits } = btcAgainstUsdc({
      balance: '0.1',
      rate: '0.2',
      requirement: '0',
      ltvs: ['33.333', '65', '80'],
    });

    // 0.1 * 0.2 is 0.020000000000000004 in binary floating point.
    expect(formatMoney(collateralValue)).toBe('0.02 USDC');
    expect(formatMoney(limits.initial)).toBe('0.0066666 USDC');
  });

  describe('bands', () => {
    it('places a requirement below every limit', () => {
      expect(bandOf('29999.99')).toBe('BelowInitial');
    });

    it('places a requirement exactly on the initial limit inside the initial band', () => {
      expect(bandOf('30000')).toBe('AtInitial');
    });

    it('places a requirement one smallest unit below a limit in the band beneath it', () => {
      expect(bandOf('38999.999999')).toBe('AtInitial');
    });

    it('places a requirement exactly on the maintenance limit inside the maintenance band', () => {
      expect(bandOf('39000')).toBe('AtMaintenance');
    });

    it('places a requirement exactly on the liquidation limit inside the liquidation band', () => {
      expect(bandOf('48000')).toBe('AtLiquidation');
    });

    it('places a requirement above every limit in the liquidation band', () => {
      expect(bandOf('1000000')).toBe('AtLiquidation');
    });
  });

  describe('when limits coincide', () => {
    it('resolves a shared maintenance and liquidation threshold as the more severe band', () => {
      expect(bandOf('39000', ['50', '65', '65'])).toBe('AtLiquidation');
    });

    it('resolves a shared initial and maintenance threshold as the more severe band', () => {
      expect(bandOf('30000', ['50', '50', '80'])).toBe('AtMaintenance');
    });

    it('collapses to two outcomes when all three ratios are equal', () => {
      expect(bandOf('47999.99', ['80', '80', '80'])).toBe('BelowInitial');
      expect(bandOf('48000', ['80', '80', '80'])).toBe('AtLiquidation');
    });
  });

  describe('edge cases', () => {
    it('treats an arrangement backing no loan as healthy, even with no collateral', () => {
      // Every limit is zero, so the literal comparison would read 0 >= 0 as liquidation. There is
      // no exposure to liquidate.
      expect(bandOf('0', ['50', '65', '80'])).toBe('BelowInitial');
      expect(
        btcAgainstUsdc({ balance: '0', rate: '30000', requirement: '0', ltvs: ['50', '65', '80'] })
          .band,
      ).toBe('BelowInitial');
    });

    it('treats collateral that has lost all its backing power as liquidation', () => {
      expect(
        btcAgainstUsdc({ balance: '0', rate: '30000', requirement: '1', ltvs: ['50', '65', '80'] })
          .band,
      ).toBe('AtLiquidation');
    });
  });

  describe('asset agreement', () => {
    const ltvs = ltvSchedule({
      initial: ltv('50'),
      maintenance: ltv('65'),
      liquidation: ltv('80'),
    });

    it('rejects a price that does not quote the collateral', () => {
      expect(() =>
        valuate({
          collateral: money('2', 'ETH'),
          requirement: money('42000', 'USDC'),
          price: price('30000', { base: 'BTC', quote: 'USDC' }),
          ltvs,
        }),
      ).toThrow(AssetMismatchError);
    });

    it('rejects a price that does not settle in the requirement asset', () => {
      expect(() =>
        valuate({
          collateral: money('2', 'BTC'),
          requirement: money('42000', 'EUR'),
          price: price('30000', { base: 'BTC', quote: 'USDC' }),
          ltvs,
        }),
      ).toThrow(AssetMismatchError);
    });
  });
});
