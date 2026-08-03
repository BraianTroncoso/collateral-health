import { describe, expect, it } from 'vitest';

import { evaluateHealth, type HealthInput } from '../src/evaluate-health.js';
import { ltv, ltvSchedule } from '../src/ltv.js';
import { formatMoney, money } from '../src/money.js';
import { price } from '../src/price.js';
import type { Status, Trigger } from '../src/status.js';

const LTVS = ltvSchedule({
  initial: ltv('50'),
  maintenance: ltv('65'),
  liquidation: ltv('80'),
});

const arrangement = (options: {
  balance?: string;
  rate: string;
  requirement: string;
  trigger?: Trigger;
  previousStatus?: Status;
}): HealthInput => ({
  collateral: money(options.balance ?? '2', 'BTC'),
  requirement: money(options.requirement, 'USDC'),
  price: price(options.rate, { base: 'BTC', quote: 'USDC' }),
  ltvs: LTVS,
  trigger: options.trigger ?? 'Recompute',
  previousStatus: options.previousStatus,
});

describe('evaluateHealth', () => {
  describe('the worked example from the brief', () => {
    const inputs = { rate: '30000', requirement: '42000' };

    it('reports the derived limits alongside the status', () => {
      const evaluation = evaluateHealth(arrangement(inputs));

      expect(formatMoney(evaluation.collateralValue)).toBe('60000 USDC');
      expect(formatMoney(evaluation.limits.initial)).toBe('30000 USDC');
      expect(formatMoney(evaluation.limits.maintenance)).toBe('39000 USDC');
      expect(formatMoney(evaluation.limits.liquidation)).toBe('48000 USDC');
    });

    it('is a maintenance margin call on an ordinary recompute', () => {
      expect(evaluateHealth(arrangement(inputs)).status).toBe('MaintenanceMarginCall');
    });

    it('is an initial margin call when the same position has just been linked', () => {
      expect(evaluateHealth(arrangement({ ...inputs, trigger: 'LoanLinked' })).status).toBe(
        'InitialMarginCall',
      );
    });
  });

  it('explains itself, so a job can log why a status changed without recomputing it', () => {
    const evaluation = evaluateHealth(arrangement({ rate: '30000', requirement: '42000' }));

    expect(evaluation.band).toBe('AtMaintenance');
    expect(evaluation.rule).toBe('R3');
    expect(evaluation.reason).toContain('Maintenance Margin Call');
  });

  it('reports the band even when policy holds the status behind it', () => {
    // An initial margin call is never promoted, so the status understates the position on purpose.
    // The band is what lets a monitoring job see the divergence.
    const evaluation = evaluateHealth(
      arrangement({ rate: '30000', requirement: '50000', previousStatus: 'InitialMarginCall' }),
    );

    expect(evaluation.status).toBe('InitialMarginCall');
    expect(evaluation.band).toBe('AtLiquidation');
    expect(evaluation.rule).toBe('R6');
  });

  describe('the life of an arrangement', () => {
    // 2 BTC backing a 25,000 USDC loan, followed through a fall in the price of Bitcoin and a
    // partial repayment. Each step feeds the previous status back in, the way a caller would.
    const requirement = '25000';

    it('starts in good standing when the loan is linked against ample collateral', () => {
      const evaluation = evaluateHealth(
        arrangement({ rate: '30000', requirement, trigger: 'LoanLinked' }),
      );

      expect(evaluation.status).toBe('GoodStanding');
    });

    it('warns as the price falls through the initial limit', () => {
      const evaluation = evaluateHealth(
        arrangement({ rate: '24000', requirement, previousStatus: 'GoodStanding' }),
      );

      expect(evaluation.status).toBe('NearMargin');
    });

    it('calls the arrangement when the price falls through the maintenance limit', () => {
      const evaluation = evaluateHealth(
        arrangement({ rate: '18000', requirement, previousStatus: 'NearMargin' }),
      );

      expect(evaluation.status).toBe('MaintenanceMarginCall');
    });

    it('holds the call through a partial recovery in the price', () => {
      const evaluation = evaluateHealth(
        arrangement({ rate: '20000', requirement, previousStatus: 'MaintenanceMarginCall' }),
      );

      expect(evaluation.band).toBe('AtInitial');
      expect(evaluation.status).toBe('MaintenanceMarginCall');
      expect(evaluation.rule).toBe('D3');
    });

    it('clears the call only once a repayment brings the loan below the initial limit', () => {
      const evaluation = evaluateHealth(
        arrangement({
          rate: '20000',
          requirement: '19000',
          previousStatus: 'MaintenanceMarginCall',
        }),
      );

      expect(evaluation.status).toBe('GoodStanding');
      expect(evaluation.rule).toBe('R7');
    });

    it('refuses to let a second loan being linked disturb a called arrangement', () => {
      const evaluation = evaluateHealth(
        arrangement({
          rate: '18000',
          requirement,
          trigger: 'LoanLinked',
          previousStatus: 'MaintenanceMarginCall',
        }),
      );

      expect(evaluation.status).toBe('MaintenanceMarginCall');
      expect(evaluation.rule).toBe('R5b');
    });
  });

  it('treats an arrangement with no previous status as one with no history to respect', () => {
    expect(evaluateHealth(arrangement({ rate: '30000', requirement: '42000' })).status).toBe(
      'MaintenanceMarginCall',
    );
  });
});
