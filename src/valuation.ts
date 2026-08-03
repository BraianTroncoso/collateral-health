import { isZero, multiply } from './decimal.js';
import { AssetMismatchError } from './errors.js';
import { asFraction, type Ltv, type LtvSchedule } from './ltv.js';
import { compareAmounts, moneyOf, type Money } from './money.js';
import type { Price } from './price.js';
import type { Band } from './status.js';

/**
 * What the numbers say, before any policy is applied.
 *
 * This module knows about money, prices and ratios, and nothing about margin calls. It answers two
 * questions: what is the collateral worth, and where does the requirement fall against the limits
 * that follow from it.
 */

export type Limits = {
  readonly initial: Money;
  readonly maintenance: Money;
  readonly liquidation: Money;
};

export type ValuationInput = {
  readonly collateral: Money;
  readonly requirement: Money;
  readonly price: Price;
  readonly ltvs: LtvSchedule;
};

export type Valuation = {
  readonly collateralValue: Money;
  readonly limits: Limits;
  readonly band: Band;
};

export function valuate(input: ValuationInput): Valuation {
  requireAgreeingAssets(input);

  const collateralValue = moneyOf(
    multiply(input.collateral.amount, input.price.rate),
    input.price.quote,
  );

  const limits: Limits = {
    initial: limitAt(collateralValue, input.ltvs.initial),
    maintenance: limitAt(collateralValue, input.ltvs.maintenance),
    liquidation: limitAt(collateralValue, input.ltvs.liquidation),
  };

  return { collateralValue, limits, band: bandOf(input.requirement, limits) };
}

/**
 * Resolved from the most severe limit downwards, which is what makes equal ratios behave. When two
 * LTVs coincide, a requirement landing exactly on their shared threshold belongs to the more severe
 * band, and asking the severe question first is all that takes.
 */
export function bandOf(requirement: Money, limits: Limits): Band {
  // An arrangement backing no loan has no exposure. Without this, zero collateral would put every
  // limit at zero and classify a zero requirement as liquidation on the strength of `0 >= 0`.
  if (isZero(requirement.amount)) return 'BelowInitial';

  if (compareAmounts(requirement, limits.liquidation) >= 0) return 'AtLiquidation';
  if (compareAmounts(requirement, limits.maintenance) >= 0) return 'AtMaintenance';
  if (compareAmounts(requirement, limits.initial) >= 0) return 'AtInitial';

  return 'BelowInitial';
}

function limitAt(collateralValue: Money, ratio: Ltv): Money {
  return moneyOf(multiply(collateralValue.amount, asFraction(ratio)), collateralValue.asset);
}

function requireAgreeingAssets({ collateral, requirement, price }: ValuationInput): void {
  if (collateral.asset !== price.base) {
    throw new AssetMismatchError(
      `The collateral is held in ${collateral.asset}, but the price quotes ${price.base}`,
    );
  }

  if (requirement.asset !== price.quote) {
    throw new AssetMismatchError(
      `The requirement is denominated in ${requirement.asset}, but the price settles in ${price.quote}`,
    );
  }
}
