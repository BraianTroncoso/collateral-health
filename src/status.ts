/** The health of a Collateral Arrangement. */
export const STATUSES = [
  'GoodStanding',
  'NearMargin',
  'InitialMarginCall',
  'MaintenanceMarginCall',
  'Liquidation',
] as const;

export type Status = (typeof STATUSES)[number];

/**
 * Where the requirement falls against the three limits.
 *
 * This is deliberately separate from the status. The band is what the numbers say right now; the
 * status is what policy allows given the band, the trigger and the history. They can differ, and
 * when they do, that difference is itself information worth reporting.
 */
export const BANDS = ['BelowInitial', 'AtInitial', 'AtMaintenance', 'AtLiquidation'] as const;

export type Band = (typeof BANDS)[number];

/** A band in which the requirement has breached the initial limit. */
export type BreachedBand = Exclude<Band, 'BelowInitial'>;

/**
 * What caused the evaluation. The domain distinguishes a loan being linked from everything else,
 * because a link is an origination decision while everything else is a market observation.
 */
export type Trigger = 'LoanLinked' | 'Recompute';

/**
 * Every decision cites the rule that produced it. `R` rules are the brief's, numbered as it numbers
 * them. `D` rules are decisions taken where the brief is silent or contradicts itself, and are
 * argued in the README. A caller that disagrees with a `D` knows exactly which line to change.
 */
export const RULES = {
  R1: 'A requirement below the initial limit is Good Standing',
  R2: 'A requirement at or above the initial limit and below the maintenance limit is Near Margin',
  R3: 'A requirement at or above the maintenance limit and below the liquidation limit is a Maintenance Margin Call',
  R4: 'A requirement at or above the liquidation limit is Liquidation',
  R5a: 'A link produces an Initial Margin Call at or above the initial limit, and Good Standing below it',
  R5b: 'A link never overrides a preexisting Maintenance Margin Call or Liquidation',
  R6: 'An Initial Margin Call is never promoted to a Maintenance Margin Call or to Liquidation',
  R7: 'A Maintenance Margin Call or Liquidation is only cleared once the requirement falls below the initial limit',
  R8: 'A Maintenance Margin Call may be promoted to Liquidation',
  D2: 'An open Initial Margin Call is held while the initial limit remains breached, rather than stepping down to Near Margin',
  D3: 'A Maintenance Margin Call or Liquidation is held while the initial limit remains breached, rather than stepping down',
} as const;

export type RuleId = keyof typeof RULES;
