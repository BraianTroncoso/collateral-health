import { asset, type Asset } from './asset.js';
import { compare, decimal, format, isDecimal, isNegative, type Decimal } from './decimal.js';
import { InvalidAmountError } from './errors.js';

/** An amount of an asset: a collateral balance, a requirement, or a limit derived from them. */
export type Money = {
  readonly amount: Decimal;
  readonly asset: Asset;
};

export function money(amount: string, symbol: string): Money {
  if (!isDecimal(amount)) {
    throw new InvalidAmountError(`"${amount}" is not an amount`);
  }

  const value = decimal(amount);

  if (isNegative(value)) {
    throw new InvalidAmountError(`An amount cannot be negative, got ${amount}`);
  }

  return { amount: value, asset: asset(symbol) };
}

/**
 * Builds money from an amount the domain has already produced, such as a collateral value or a
 * limit. It skips the checks in `money` because a product of validated, non-negative inputs cannot
 * be negative or malformed. Not part of the public API.
 */
export function moneyOf(amount: Decimal, symbol: Asset): Money {
  return { amount, asset: symbol };
}

/** Only ever called on amounts already known to share an asset. */
export function compareAmounts(left: Money, right: Money): -1 | 0 | 1 {
  return compare(left.amount, right.amount);
}

export function formatMoney(value: Money): string {
  return `${format(value.amount)} ${value.asset}`;
}
