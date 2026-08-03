# Collateral Arrangement health

[![CI](https://github.com/BraianTroncoso/collateral-health/actions/workflows/ci.yml/badge.svg)](https://github.com/BraianTroncoso/collateral-health/actions/workflows/ci.yml)

A library that answers one question: given a Collateral Arrangement and the event that triggered the
check, what is its health status?

It is a pure, synchronous function of its inputs. No clock, no randomness, no I/O, no runtime
dependencies. Prices and the previous status are supplied by the caller, so an HTTP handler, a
revaluation job and a replay of yesterday's book all run the same code and get the same answers.

## Where to look first

`src/policy.ts` is the whole problem in about a hundred lines. It takes a previous status, a trigger
and a band, and returns a status together with the rule that produced it. `tests/policy.test.ts`
covers all forty-eight combinations of the three as a pair of tables. If you read two files, read
those two.

Everything else is support: `src/valuation.ts` turns collateral into limits, and the value objects
make sure nothing impossible reaches either of them. The calls I had to make where the brief is
silent or contradicts itself are argued under [assumptions and decisions](#assumptions-and-decisions),
and the contradiction is the fourth one.

## What it computes

A CA holds collateral in one asset and backs a loan denominated in another. Three loan-to-value
ratios turn the collateral into three limits, and the requirement is compared against them.

| | |
| --- | --- |
| Collateral balance | 2 BTC |
| Price | 30,000 USDC/BTC |
| Collateral value | 60,000 USDC |
| Initial limit (50%) | 30,000 USDC |
| Maintenance limit (65%) | 39,000 USDC |
| Liquidation limit (80%) | 48,000 USDC |

A requirement of 42,000 USDC sits at or above the maintenance limit and below the liquidation limit.
On an ordinary recompute that is a Maintenance Margin Call. On a link it is an Initial Margin Call.
Same position, different status, because the event that produced it was different. That distinction
is most of what this library is about.

## Using it

```ts
import { evaluateHealth, ltv, ltvSchedule, money, price } from 'collateral-health';

const evaluation = evaluateHealth({
  collateral: money('2', 'BTC'),
  requirement: money('42000', 'USDC'),
  price: price('30000', { base: 'BTC', quote: 'USDC' }),
  ltvs: ltvSchedule({
    initial: ltv('50'),
    maintenance: ltv('65'),
    liquidation: ltv('80'),
  }),
  trigger: 'Recompute',
  previousStatus: 'NearMargin',
});

evaluation.status;            // 'MaintenanceMarginCall'
evaluation.band;              // 'AtMaintenance'
evaluation.rule;              // 'R3'
evaluation.reason;            // 'A requirement at or above the maintenance limit and below ...'
evaluation.limits.maintenance // 39000 USDC
```

`previousStatus` is omitted the first time an arrangement is evaluated. `trigger` is `'LoanLinked'`
when a loan is being linked and `'Recompute'` for everything else: a price move, a change in balance,
a repayment.

The result carries more than the status because the two consumers need different things from it. A
controller renders the limits. A job needs to explain why a status changed, which is what `rule` and
`reason` are for, and needs to see the market position even when policy is holding the status behind
it, which is what `band` is for.

## The rules

An arrangement enters the machine when a loan is linked to it, and moves from there on every
recompute: a price move, a change in balance, a repayment.

```mermaid
stateDiagram-v2
    direction LR

    GS  : Good Standing
    NM  : Near Margin
    IMC : Initial Margin Call
    MMC : Maintenance Margin Call
    LIQ : Liquidation

    [*] --> GS  : linked below initial
    [*] --> IMC : linked at or above initial

    GS  --> NM  : reaches initial
    GS  --> MMC : reaches maintenance
    GS  --> LIQ : reaches liquidation
    NM  --> MMC : reaches maintenance
    NM  --> LIQ : reaches liquidation
    MMC --> LIQ : reaches liquidation

    IMC --> IMC : held, never promoted
    MMC --> MMC : held
    LIQ --> LIQ : held

    NM  --> GS  : falls below initial
    IMC --> GS  : falls below initial
    MMC --> GS  : falls below initial
    LIQ --> GS  : falls below initial
```

Two things are worth reading off the diagram. Every arrow out of a called arrangement points either
sideways to a more severe status or all the way home to Good Standing, never one step back down. And
an Initial Margin Call has no incoming arrow other than the one from a link, which is not an
oversight: it is the rule the whole model turns on.

### The same thing, exhaustively

Abbreviated: GS good standing, NM near margin, IMC initial margin call, MMC maintenance margin call,
LIQ liquidation.

**Ordinary recompute**

| Previous status | req below initial | at initial | at maintenance | at liquidation |
| --- | --- | --- | --- | --- |
| none | GS | NM | MMC | LIQ |
| GS | GS | NM | MMC | LIQ |
| NM | GS | NM | MMC | LIQ |
| IMC | GS | IMC | IMC | IMC |
| MMC | GS | MMC | MMC | LIQ |
| LIQ | GS | LIQ | LIQ | LIQ |

**Link**

| Previous status | req below initial | req at or above initial |
| --- | --- | --- |
| none | GS | IMC |
| GS | GS | IMC |
| NM | GS | IMC |
| IMC | GS | IMC |
| MMC | MMC | MMC |
| LIQ | LIQ | LIQ |

The link table has two columns rather than four because a link does not care which higher limit was
crossed. Reading down the tables, three properties stand out, and each is asserted directly in
`tests/invariants.test.ts` rather than left implied by the cases:

- Severity never falls while the requirement is at or above the initial limit.
- Every status clears straight to Good Standing, never through an intermediate status on the way
  down.
- An Initial Margin Call is only ever created by a link.

Limits are compared from the most severe downwards, so when two LTVs are equal, a requirement landing
exactly on their shared threshold belongs to the more severe band. No special case is needed for it.

## How it is put together

The domain splits cleanly in two, and the split is the main design decision here.

```
valuation.ts   what the numbers say      money, prices and ratios, no rules
policy.ts      what we do about it       statuses, triggers and bands, no arithmetic
evaluate-health.ts   composes the two
```

`decide()` in `policy.ts` takes a previous status, a trigger and a band, and returns a status and the
rule that produced it. It does not know what Bitcoin is, what a price is, or how a limit is derived.
That matters because the arithmetic in this domain is trivial and the rules are not: the rules earn a
home where they can be read on their own and tested exhaustively without constructing a single
amount of money. `tests/policy.test.ts` covers all forty-eight combinations of previous status,
trigger and band as a pair of tables that mirror the ones above.

The rest is small and single-purpose:

| | |
| --- | --- |
| `decimal.ts` | Exact arithmetic |
| `asset.ts`, `money.ts`, `price.ts`, `ltv.ts` | Value objects that validate on construction |
| `status.ts` | The status, band and trigger types, and the rule catalogue |
| `errors.ts` | Typed errors sharing one base class |

Every decision cites a rule. Rules prefixed `R` are the brief's, numbered as it numbers them. Rules
prefixed `D` are decisions taken where the brief is silent or contradicts itself, and each is argued
below. If a reviewer disagrees with a `D`, the tables above show exactly which cells move.

## Assumptions and decisions

The brief is close to a real domain, and like most real specs it has gaps and one place where the
literal wording and the likely intent diverge. These are the calls I made.

**An Initial Margin Call can only be produced by a link.** The four base rules partition the whole
number line and none of them yields an Initial Margin Call, while the link rule yields it explicitly.
Read literally, an ordinary recompute can never create one, and I kept that reading rather than
treating it as an omission. The initial LTV is an origination criterion, not a loss threshold: it
answers whether we would write this loan against this collateral today. Breaching it because the
market moved is a warning, which is what Near Margin is for. Breaching it at the moment a loan is
attached is a defect in the arrangement itself, which is what an Initial Margin Call is for.

**An open Initial Margin Call is held, not stepped down.** The brief forbids promoting one, and says
nothing about the requirement drifting back into the Near Margin band. I hold the call until the
requirement falls below the initial limit, which clears it to Good Standing. The argument is that an
Initial Margin Call can only exist inside the Near Margin band in the first place, so a call that
stepped down would erase itself on the very next recompute with nothing having changed. That cannot
be the intent. (`D2` in the code.)

**A Maintenance Margin Call and a Liquidation are held the same way.** The brief gives the exit
condition and describes promotion, but not what happens in between. Severity is monotonically
non-decreasing while the requirement is at or above the initial limit. The exit condition is
deliberately asymmetric in the brief: an arrangement is called at the maintenance limit but released
only below the initial one, which is a hysteresis band that stops the status oscillating on ordinary
price noise. De-escalating between severities would put that noise straight back. (`D3`.)

**A link never touches an arrangement that is already called, in either direction.** This is the one
real contradiction. Rule 5 says a link leaves a preexisting Maintenance Margin Call or Liquidation
unchanged. Rule 7 says those statuses return to Good Standing once the requirement is below the
initial limit. When a link lands below the initial limit, the two disagree. I let rule 5 win: its
wording is unconditional and it is the more specific rule, and a link carries no new market
information, so it should neither raise nor clear a risk status. If the requirement really is below
the initial limit, the next ordinary recompute clears it under rule 7 and nothing is lost. Clearing a
live margin call as a side effect of linking a loan is the more dangerous of the two readings.

**An arrangement backing no loan is in Good Standing.** With no collateral all three limits are zero,
and a requirement of zero satisfies "at or above", which the band rules would classify as
Liquidation. There is no exposure to liquidate. Zero collateral against a positive requirement is
still Liquidation, which is correct.

**Invalid input is refused, not turned into a status.** A negative balance, LTVs out of order, a
price that does not convert the collateral into the asset the requirement is denominated in: these
are defects in the input, not health outcomes. Value objects validate on construction and throw, so
`evaluateHealth` is total once its inputs exist and the classifier has no defensive branches. The
errors share a base class, so a controller can map the family to a 400 in one catch while a job can
still tell an operator mistake from a broken price feed.

**LTV ordering is enforced, magnitude is not.** The brief requires initial no greater than
maintenance no greater than liquidation, and allows any two to be equal. It says nothing about an
upper bound, so nothing here caps an LTV at 100%.

**A price of zero is refused.** A zero or negative quote is a broken feed rather than a market. This
is the most opinionated of these calls and the easiest to reverse: removing the check makes zero
collateral value flow through as Liquidation, which is arguably the more honest behaviour for an
asset that genuinely went to nothing.

**One collateral balance, one price.** The brief describes a CA holding a balance in one asset.
Multi-asset baskets change the domain rather than extend it, since they bring per-asset haircuts and
per-asset ratios with them.

**No floating point anywhere in the decision path.** Every rule in this domain turns on "at or
above", so a comparison that is wrong in the last bit is a margin call that is wrong at the
threshold, and the threshold is exactly where this code gets used. Amounts are parsed from strings
into an integer number of units at a known scale. The only operations the domain needs are
multiplication, which adds the scales, and comparison, which lines them up. Both are exact. Nothing
divides, so nothing rounds.

## Tradeoffs

**A hand-rolled decimal instead of a library.** `decimal.ts` is about sixty lines because the domain
needs two operations, not a numeric tower. That keeps the package free of runtime dependencies, which
matters for something intended to be dropped into an existing system. The cost is that it does not
divide, so an arrangement that needs a ratio expressed as `a/b` rather than as a decimal percentage
would need work. If the wider system already uses `decimal.js` or `big.js`, replacing this module is
a contained change.

**Amounts are constructed from strings.** `money('0.1', 'BTC')` rather than `money(0.1, 'BTC')`. It
is slightly less convenient at a call site, and it is the only way to guarantee that a value was
never a `number`. Values arriving from a database or an HTTP body are strings already.

**Errors rather than a result type.** A `Result` would push validation into the type system, but it
would also make the common path noisier for every consumer. Given that all of these failures are
programmer or configuration errors rather than expected outcomes, throwing at construction and
keeping `evaluateHealth` total seemed the better trade.

**The band is reported alongside the status.** This costs a field on every evaluation. It earns its
place because two of the rules deliberately hold a status behind the market, and an arrangement
pinned at Initial Margin Call while its requirement is above the liquidation limit is a real risk
position that the status alone hides. Reporting both lets a monitoring job see the divergence without
reimplementing the arithmetic.

## What is not here

Persistence, transport, scheduling, and the act of issuing a margin call or executing a liquidation.
Price discovery: prices are an input. Interest accrual, fees, partial liquidation, multi-asset
collateral and per-asset haircuts.

## What I would do next

The rule I am least comfortable with is the ban on promoting an Initial Margin Call. Followed
literally, an arrangement in that state whose collateral collapses stays in it indefinitely and is
never liquidated. I implemented the rule as written and reported the band so the position is at least
visible, but in a real system this needs a product decision rather than a developer's guess, and it
is the first question I would bring to the domain expert. The same goes for Liquidation being
reversible: rule 7 lists it among the statuses that return to Good Standing, which is unusual, since
once collateral starts being sold the action cannot be undone.

After that, in rough order: property-based tests over the rules, which suit the invariants better
than the case tables do; an explicit transition log in the result, so a caller gets the whole story
rather than one rule id; and the multi-asset collateral question, which is worth answering before it
is needed rather than after.

Roughly three hours went into this. Most of it went on the two tables and the decisions above rather
than on code, which is where I think the risk in this problem actually lives.

## Running it

```
npm install
npm test        # 141 tests
npm run check   # types and tests
npm run build
```

Requires Node 20 or newer.
