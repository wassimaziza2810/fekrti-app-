// Revenue sharing between a project and its investors (docs/fekrti-ameliorations2.md §11).
// Amounts are whole TND (like investments), never floats. Pure functions only: the controller persists the result.
// ponytail: no contract or escrow behind a payout; the server writes the rows the demo shows.

export const SHARE_MIN_PCT = 6
export const SHARE_MAX_PCT = 12
export const SHARE_DEFAULT_PCT = 8
export const SHARE_CAP_MULTIPLIER = 1.4
export const SHARE_MAX_MONTHS = 48
export const SHARE_MIN_PAYOUT_TND = 20
export const SHARE_PAYOUT_DAY = 5

/** A share percentage is valid only inside 6–12 %, as whole points. */
export const isValidSharePct = (pct) => Number.isInteger(Number(pct)) && Number(pct) >= SHARE_MIN_PCT && Number(pct) <= SHARE_MAX_PCT

/** Total an investor may receive before the obligation ends: 1,4 × what they put in. */
export const shareCap = (investedTnd) => Math.round(Number(investedTnd) * SHARE_CAP_MULTIPLIER)

/** What the project owes its investors for one month, before splitting it pro rata. */
export const monthlyShare = (revenueTnd, pct) => Math.max(0, Math.round((Number(revenueTnd) * Number(pct)) / 100))

/**
 * Does this percentage reach the cap before month 48? Used at approval; a project whose projection misses is
 * refused with `insufficient-projection` rather than accepted with an unpayable promise.
 */
export function shareProjection({ raisedTnd, pct, monthlyRevenueTnd }) {
  const cap = shareCap(raisedTnd)
  const monthly = monthlyShare(monthlyRevenueTnd, pct)
  if (!cap || monthly <= 0) return { ok: false, cap, monthly, months: null, reason: 'projection' }
  const months = Math.ceil(cap / monthly)
  return { ok: months <= SHARE_MAX_MONTHS, cap, monthly, months, reason: months <= SHARE_MAX_MONTHS ? null : 'insufficient-projection' }
}

/**
 * Split one month's total pro rata by invested amount, in whole TND. Floor every share, then hand the rounding
 * remainder out largest-fraction first so the rows always add up to the total exactly.
 */
export function splitShares(totalTnd, tickets) {
  const amount = Math.round(Number(totalTnd))
  const base = tickets.map((t) => Number(t.amount) || 0)
  const invested = base.reduce((sum, n) => sum + n, 0)
  if (!invested || amount <= 0) return tickets.map(() => 0)
  const exact = base.map((n) => (amount * n) / invested)
  const out = exact.map((n) => Math.floor(n))
  let left = amount - out.reduce((sum, n) => sum + n, 0)
  const order = exact
    .map((n, i) => ({ i, frac: n - Math.floor(n) }))
    .sort((a, b) => b.frac - a.frac || b.i - a.i)
  for (let k = 0; left > 0; k += 1, left -= 1) out[order[k % order.length].i] += 1
  return out
}

/**
 * One month of payouts. Each ticket is capped at 1,4 × its own amount, so a finished ticket stops without
 * dragging the others. A share under 20 DT is carried to the next month, unless it is the final remainder.
 */
export function monthlyPayouts({ revenueTnd, pct, tickets, month }) {
  const total = monthlyShare(revenueTnd, pct)
  const gross = splitShares(total, tickets)
  return tickets.map((t, i) => {
    const cap = shareCap(t.amount)
    const returned = Number(t.totalReturned) || 0
    const remaining = Math.max(0, cap - returned)
    const raw = Math.min(gross[i], remaining)
    const final = raw >= remaining // this payment closes the ticket
    const amount = raw < SHARE_MIN_PAYOUT_TND && !final ? 0 : raw
    return {
      investmentId: t.id,
      month,
      amount,
      gross: gross[i],
      cap,
      returned,
      remaining: remaining - amount,
      finished: remaining - amount === 0,
      carried: amount === 0 && gross[i] > 0,
    }
  })
}
