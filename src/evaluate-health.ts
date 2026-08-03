import type { LtvSchedule } from './ltv.js';
import type { Money } from './money.js';
import { decide } from './policy.js';
import type { Price } from './price.js';
import { RULES, type Band, type RuleId, type Status, type Trigger } from './status.js';
import { valuate, type Limits } from './valuation.js';

/**
 * The health of a Collateral Arrangement, in one call.
 *
 * Pure and synchronous: the same inputs always produce the same evaluation, with no clock, no
 * randomness and no I/O. Prices and the previous status are supplied by the caller, which is what
 * lets an HTTP handler, a revaluation job and a replay of yesterday's book all share this code.
 */

export type HealthInput = {
  readonly collateral: Money;
  readonly requirement: Money;
  readonly ltvs: LtvSchedule;
  readonly price: Price;
  readonly trigger: Trigger;
  /** Omitted the first time an arrangement is evaluated. */
  readonly previousStatus?: Status | undefined;
};

export type HealthEvaluation = {
  readonly status: Status;
  /**
   * Where the requirement actually falls. The status can sit behind this on purpose, because some
   * rules hold a status against the market, so the two are reported side by side.
   */
  readonly band: Band;
  /** The rule that produced the status, and its wording. */
  readonly rule: RuleId;
  readonly reason: string;
  readonly collateralValue: Money;
  readonly limits: Limits;
};

export function evaluateHealth(input: HealthInput): HealthEvaluation {
  const { collateralValue, limits, band } = valuate(input);

  const { status, rule } = decide({
    previousStatus: input.previousStatus,
    trigger: input.trigger,
    band,
  });

  return { status, band, rule, reason: RULES[rule], collateralValue, limits };
}
