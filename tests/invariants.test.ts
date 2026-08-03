import { describe, expect, it } from 'vitest';

import { decide } from '../src/policy.js';
import { BANDS, STATUSES, type Band, type Status, type Trigger } from '../src/status.js';

/**
 * The case tables in policy.test.ts say what happens. These say what must always be true, which is
 * what a reader needs in order to trust the tables. They are asserted over the whole decision
 * surface rather than over chosen examples.
 */

const SEVERITY: Record<Status, number> = {
  GoodStanding: 0,
  NearMargin: 1,
  InitialMarginCall: 2,
  MaintenanceMarginCall: 3,
  Liquidation: 4,
};

const TRIGGERS: readonly Trigger[] = ['Recompute', 'LoanLinked'];
const PREVIOUS_STATES: readonly (Status | undefined)[] = [undefined, ...STATUSES];

const everyCase = (): ReadonlyArray<{
  previousStatus: Status | undefined;
  trigger: Trigger;
  band: Band;
  status: Status;
}> =>
  PREVIOUS_STATES.flatMap((previousStatus) =>
    TRIGGERS.flatMap((trigger) =>
      BANDS.map((band) => ({
        previousStatus,
        trigger,
        band,
        status: decide({ previousStatus, trigger, band }).status,
      })),
    ),
  );

const describeCase = (previousStatus: Status | undefined, trigger: Trigger, band: Band) =>
  `${previousStatus ?? 'no previous status'} + ${trigger} + ${band}`;

describe('invariants', () => {
  it('I1: severity never falls while the requirement is at or above the initial limit', () => {
    for (const { previousStatus, trigger, band, status } of everyCase()) {
      if (band === 'BelowInitial' || previousStatus === undefined) continue;

      expect(
        SEVERITY[status],
        `severity fell on ${describeCase(previousStatus, trigger, band)}`,
      ).toBeGreaterThanOrEqual(SEVERITY[previousStatus]);
    }
  });

  it('I2: a called arrangement holds, escalates, or clears straight to good standing', () => {
    const called: readonly Status[] = [
      'InitialMarginCall',
      'MaintenanceMarginCall',
      'Liquidation',
    ];

    for (const { previousStatus, trigger, band, status } of everyCase()) {
      if (previousStatus === undefined || !called.includes(previousStatus)) continue;

      const held = status === previousStatus;
      const cleared = status === 'GoodStanding';
      const escalated = SEVERITY[status] > SEVERITY[previousStatus];

      expect(
        held || cleared || escalated,
        `${describeCase(previousStatus, trigger, band)} stepped down to ${status}`,
      ).toBe(true);
    }
  });

  it('I3: an initial margin call is only ever created by a link', () => {
    for (const { previousStatus, trigger, band, status } of everyCase()) {
      if (status !== 'InitialMarginCall' || previousStatus === 'InitialMarginCall') continue;

      expect(trigger, `created without a link on ${describeCase(previousStatus, trigger, band)}`).toBe(
        'LoanLinked',
      );
    }
  });

  it('I4: a link never produces near margin', () => {
    for (const { previousStatus, trigger, band, status } of everyCase()) {
      if (trigger !== 'LoanLinked') continue;

      expect(status, describeCase(previousStatus, trigger, band)).not.toBe('NearMargin');
    }
  });

  it('I5: a link never pushes an arrangement past an initial margin call', () => {
    for (const { previousStatus, trigger, band, status } of everyCase()) {
      if (trigger !== 'LoanLinked') continue;

      const ceiling = Math.max(SEVERITY.InitialMarginCall, SEVERITY[previousStatus ?? 'GoodStanding']);

      expect(
        SEVERITY[status],
        `${describeCase(previousStatus, trigger, band)} produced ${status}`,
      ).toBeLessThanOrEqual(ceiling);
    }
  });

  it('I6: the decision depends on nothing but its inputs', () => {
    const input = { previousStatus: 'NearMargin', trigger: 'Recompute', band: 'AtMaintenance' } as const;

    expect(decide(input)).toEqual(decide(input));
  });
});
