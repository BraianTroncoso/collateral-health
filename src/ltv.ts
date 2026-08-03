import {
  compare,
  decimal,
  format,
  isDecimal,
  isNegative,
  movePointLeft,
  type Decimal,
} from './decimal.js';
import { InvalidLtvError } from './errors.js';

/**
 * A loan-to-value ratio, held as the percentage the business writes and applied as the fraction the
 * arithmetic needs.
 */
export type Ltv = {
  readonly percent: Decimal;
};

/** The three ratios of a Collateral Arrangement, in the order the domain requires them. */
export type LtvSchedule = {
  readonly initial: Ltv;
  readonly maintenance: Ltv;
  readonly liquidation: Ltv;
};

export function ltv(percent: string): Ltv {
  if (!isDecimal(percent)) {
    throw new InvalidLtvError(`"${percent}" is not a percentage`);
  }

  const value = decimal(percent);

  if (isNegative(value)) {
    throw new InvalidLtvError(`An LTV cannot be negative, got ${percent}`);
  }

  return { percent: value };
}

/**
 * The brief requires `initial <= maintenance <= liquidation` and allows any two of them to be
 * equal. Nothing in the domain caps an LTV at 100%, so nothing here does either.
 */
export function ltvSchedule(schedule: LtvSchedule): LtvSchedule {
  if (compare(schedule.initial.percent, schedule.maintenance.percent) > 0) {
    throw new InvalidLtvError(
      `The initial LTV (${formatLtv(schedule.initial)}) is above the maintenance LTV (${formatLtv(schedule.maintenance)})`,
    );
  }

  if (compare(schedule.maintenance.percent, schedule.liquidation.percent) > 0) {
    throw new InvalidLtvError(
      `The maintenance LTV (${formatLtv(schedule.maintenance)}) is above the liquidation LTV (${formatLtv(schedule.liquidation)})`,
    );
  }

  return schedule;
}

export function asFraction(value: Ltv): Decimal {
  return movePointLeft(value.percent, 2);
}

export function formatLtv(value: Ltv): string {
  return `${format(value.percent)}%`;
}
