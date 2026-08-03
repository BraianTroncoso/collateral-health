import type { Band, BreachedBand, RuleId, Status, Trigger } from './status.js';

/**
 * The rules of the domain, and nothing else.
 *
 * This module knows about statuses, triggers and bands. It does not know what a Bitcoin is, what a
 * price is, or how a limit is derived. That separation is the point: the arithmetic is obvious and
 * the rules are not, so the rules get a home where they can be read and tested on their own.
 */

export type PolicyInput = {
  readonly previousStatus?: Status | undefined;
  readonly trigger: Trigger;
  readonly band: Band;
};

export type PolicyDecision = {
  readonly status: Status;
  readonly rule: RuleId;
};

export function decide({ previousStatus, trigger, band }: PolicyInput): PolicyDecision {
  if (trigger === 'LoanLinked') {
    return decideOnLink(previousStatus, band);
  }

  if (band === 'BelowInitial') {
    return clear(previousStatus);
  }

  return decideWhileBreached(previousStatus, band);
}

/**
 * A link is an origination decision, so it answers one question only: would we write this loan
 * against this collateral today? It can raise an Initial Margin Call and it can leave the
 * arrangement healthy, and that is all it can do (R5a).
 *
 * The exception (R5b) is that a link carries no new market information, so it must not touch an
 * arrangement that is already under a maintenance call or in liquidation. Note that this holds even
 * when the requirement is below the initial limit and R7 would otherwise clear it: clearing a live
 * call as a side effect of linking a loan is the more dangerous reading, and the next ordinary
 * recompute clears it anyway.
 */
function decideOnLink(previousStatus: Status | undefined, band: Band): PolicyDecision {
  if (previousStatus === 'MaintenanceMarginCall' || previousStatus === 'Liquidation') {
    return { status: previousStatus, rule: 'R5b' };
  }

  return band === 'BelowInitial'
    ? { status: 'GoodStanding', rule: 'R5a' }
    : { status: 'InitialMarginCall', rule: 'R5a' };
}

/**
 * The requirement is below the initial limit, which is the single cure condition in this domain.
 * Every status clears from here, and clears directly to Good Standing rather than stepping back
 * down through the intermediate statuses.
 */
function clear(previousStatus: Status | undefined): PolicyDecision {
  const wasCalled =
    previousStatus === 'MaintenanceMarginCall' || previousStatus === 'Liquidation';

  return { status: 'GoodStanding', rule: wasCalled ? 'R7' : 'R1' };
}

/**
 * The requirement is at or above the initial limit. What happens next depends on what the
 * arrangement was already doing, because a status that has been raised is not withdrawn by the
 * market drifting back a little; it is withdrawn by being cured.
 */
function decideWhileBreached(
  previousStatus: Status | undefined,
  band: BreachedBand,
): PolicyDecision {
  switch (previousStatus) {
    case 'InitialMarginCall':
      // Held either way. Escalating is forbidden outright; stepping down is not addressed by the
      // brief, but an initial margin call can only exist inside the near margin band, so a call
      // that stepped down would erase itself on the next recompute with nothing having changed.
      return band === 'AtInitial'
        ? { status: 'InitialMarginCall', rule: 'D2' }
        : { status: 'InitialMarginCall', rule: 'R6' };

    case 'MaintenanceMarginCall':
      if (band === 'AtLiquidation') return { status: 'Liquidation', rule: 'R8' };

      return band === 'AtMaintenance'
        ? { status: 'MaintenanceMarginCall', rule: 'R3' }
        : { status: 'MaintenanceMarginCall', rule: 'D3' };

    case 'Liquidation':
      return band === 'AtLiquidation'
        ? { status: 'Liquidation', rule: 'R4' }
        : { status: 'Liquidation', rule: 'D3' };

    case undefined:
    case 'GoodStanding':
    case 'NearMargin':
      return fromBand(band);

    default:
      return unreachable(previousStatus);
  }
}

/** The base classification, applied when no history constrains the outcome. */
function fromBand(band: BreachedBand): PolicyDecision {
  switch (band) {
    case 'AtInitial':
      return { status: 'NearMargin', rule: 'R2' };
    case 'AtMaintenance':
      return { status: 'MaintenanceMarginCall', rule: 'R3' };
    case 'AtLiquidation':
      return { status: 'Liquidation', rule: 'R4' };
    default:
      return unreachable(band);
  }
}

/** Turns a future sixth status into a compile error rather than a silent fall-through. */
function unreachable(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}
