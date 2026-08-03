/**
 * Collateral Arrangement health.
 *
 * The entry point is `evaluateHealth`. The two halves it composes are exported as well, for callers
 * that only need one: `valuate` when a service already has limits to render, `decide` when a
 * simulation wants to explore the rules without touching prices.
 */

export { evaluateHealth } from './evaluate-health.js';
export type { HealthEvaluation, HealthInput } from './evaluate-health.js';

export { bandOf, valuate } from './valuation.js';
export type { Limits, Valuation, ValuationInput } from './valuation.js';

export { decide } from './policy.js';
export type { PolicyDecision, PolicyInput } from './policy.js';

export { asset } from './asset.js';
export type { Asset } from './asset.js';

export { compareAmounts, formatMoney, money } from './money.js';
export type { Money } from './money.js';

export { formatPrice, price } from './price.js';
export type { Price } from './price.js';

export { formatLtv, ltv, ltvSchedule } from './ltv.js';
export type { Ltv, LtvSchedule } from './ltv.js';

export { BANDS, RULES, STATUSES } from './status.js';
export type { Band, RuleId, Status, Trigger } from './status.js';

export {
  AssetMismatchError,
  CollateralHealthError,
  InvalidAmountError,
  InvalidAssetError,
  InvalidLtvError,
  InvalidPriceError,
} from './errors.js';
