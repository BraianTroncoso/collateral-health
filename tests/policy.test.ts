import { describe, expect, it } from 'vitest';

import { decide } from '../src/policy.js';
import { BANDS, RULES, STATUSES, type Band, type RuleId, type Status } from '../src/status.js';

/**
 * The decision surface of this domain is small enough to write down in full: six possible previous
 * states (none, plus the five statuses) against four bands, for each of the two triggers. These two
 * tables are the specification. If a rule ever changes, exactly one cell should move.
 */

type PreviousState = 'none' | Status;

const previousOf = (state: PreviousState): Status | undefined =>
  state === 'none' ? undefined : state;

const BY_BAND = (
  belowInitial: Status,
  atInitial: Status,
  atMaintenance: Status,
  atLiquidation: Status,
): Record<Band, Status> => ({
  BelowInitial: belowInitial,
  AtInitial: atInitial,
  AtMaintenance: atMaintenance,
  AtLiquidation: atLiquidation,
});

//                                    below initial     at initial          at maintenance            at liquidation
const ON_RECOMPUTE: Record<PreviousState, Record<Band, Status>> = {
  none:                  BY_BAND('GoodStanding', 'NearMargin',            'MaintenanceMarginCall', 'Liquidation'),
  GoodStanding:          BY_BAND('GoodStanding', 'NearMargin',            'MaintenanceMarginCall', 'Liquidation'),
  NearMargin:            BY_BAND('GoodStanding', 'NearMargin',            'MaintenanceMarginCall', 'Liquidation'),
  InitialMarginCall:     BY_BAND('GoodStanding', 'InitialMarginCall',     'InitialMarginCall',     'InitialMarginCall'),
  MaintenanceMarginCall: BY_BAND('GoodStanding', 'MaintenanceMarginCall', 'MaintenanceMarginCall', 'Liquidation'),
  Liquidation:           BY_BAND('GoodStanding', 'Liquidation',           'Liquidation',           'Liquidation'),
};

//                                    below initial     at initial          at maintenance            at liquidation
const ON_LINK: Record<PreviousState, Record<Band, Status>> = {
  none:                  BY_BAND('GoodStanding', 'InitialMarginCall',     'InitialMarginCall',     'InitialMarginCall'),
  GoodStanding:          BY_BAND('GoodStanding', 'InitialMarginCall',     'InitialMarginCall',     'InitialMarginCall'),
  NearMargin:            BY_BAND('GoodStanding', 'InitialMarginCall',     'InitialMarginCall',     'InitialMarginCall'),
  InitialMarginCall:     BY_BAND('GoodStanding', 'InitialMarginCall',     'InitialMarginCall',     'InitialMarginCall'),
  MaintenanceMarginCall: BY_BAND('MaintenanceMarginCall', 'MaintenanceMarginCall', 'MaintenanceMarginCall', 'MaintenanceMarginCall'),
  Liquidation:           BY_BAND('Liquidation',  'Liquidation',           'Liquidation',           'Liquidation'),
};

const PREVIOUS_STATES: readonly PreviousState[] = ['none', ...STATUSES];

const casesOf = (table: Record<PreviousState, Record<Band, Status>>) =>
  PREVIOUS_STATES.flatMap((previous) =>
    BANDS.map((band) => ({ previous, band, expected: table[previous][band] })),
  );

describe('decide', () => {
  describe('on an ordinary recompute', () => {
    it.each(casesOf(ON_RECOMPUTE))(
      'from $previous with the requirement $band gives $expected',
      ({ previous, band, expected }) => {
        const decision = decide({
          previousStatus: previousOf(previous),
          trigger: 'Recompute',
          band,
        });

        expect(decision.status).toBe(expected);
      },
    );
  });

  describe('on a link', () => {
    it.each(casesOf(ON_LINK))(
      'from $previous with the requirement $band gives $expected',
      ({ previous, band, expected }) => {
        const decision = decide({
          previousStatus: previousOf(previous),
          trigger: 'LoanLinked',
          band,
        });

        expect(decision.status).toBe(expected);
      },
    );
  });

  it('is defined for every combination the domain allows', () => {
    expect(casesOf(ON_RECOMPUTE).length + casesOf(ON_LINK).length).toBe(
      (STATUSES.length + 1) * BANDS.length * 2,
    );
  });
});

describe('the rule behind a decision', () => {
  const ruleFor = (previous: PreviousState, band: Band, trigger: 'Recompute' | 'LoanLinked') =>
    decide({ previousStatus: previousOf(previous), trigger, band }).rule;

  it('cites the base classification when there is no history to respect', () => {
    expect(ruleFor('GoodStanding', 'BelowInitial', 'Recompute')).toBe('R1');
    expect(ruleFor('GoodStanding', 'AtInitial', 'Recompute')).toBe('R2');
    expect(ruleFor('GoodStanding', 'AtMaintenance', 'Recompute')).toBe('R3');
    expect(ruleFor('GoodStanding', 'AtLiquidation', 'Recompute')).toBe('R4');
  });

  it('cites the link rule when a link sets the status', () => {
    expect(ruleFor('GoodStanding', 'AtLiquidation', 'LoanLinked')).toBe('R5a');
  });

  it('cites the link exception when a link is refused the right to change a called arrangement', () => {
    expect(ruleFor('MaintenanceMarginCall', 'AtLiquidation', 'LoanLinked')).toBe('R5b');
    expect(ruleFor('Liquidation', 'BelowInitial', 'LoanLinked')).toBe('R5b');
  });

  it('cites the promotion ban when an initial margin call would otherwise escalate', () => {
    expect(ruleFor('InitialMarginCall', 'AtMaintenance', 'Recompute')).toBe('R6');
    expect(ruleFor('InitialMarginCall', 'AtLiquidation', 'Recompute')).toBe('R6');
  });

  it('cites the cure condition when a called arrangement is released', () => {
    expect(ruleFor('MaintenanceMarginCall', 'BelowInitial', 'Recompute')).toBe('R7');
    expect(ruleFor('Liquidation', 'BelowInitial', 'Recompute')).toBe('R7');
  });

  it('cites the promotion rule when maintenance becomes liquidation', () => {
    expect(ruleFor('MaintenanceMarginCall', 'AtLiquidation', 'Recompute')).toBe('R8');
  });

  it('cites our own decision where the brief is silent', () => {
    // The brief never says what happens to an open initial margin call that drifts back into the
    // near margin band, nor to a called arrangement whose band improves without being cured.
    expect(ruleFor('InitialMarginCall', 'AtInitial', 'Recompute')).toBe('D2');
    expect(ruleFor('MaintenanceMarginCall', 'AtInitial', 'Recompute')).toBe('D3');
    expect(ruleFor('Liquidation', 'AtMaintenance', 'Recompute')).toBe('D3');
  });

  it('leaves no rule unreachable', () => {
    const reached = new Set<RuleId>();

    for (const trigger of ['Recompute', 'LoanLinked'] as const) {
      for (const previous of PREVIOUS_STATES) {
        for (const band of BANDS) {
          reached.add(ruleFor(previous, band, trigger));
        }
      }
    }

    expect([...reached].sort()).toEqual(Object.keys(RULES).sort());
  });
});
