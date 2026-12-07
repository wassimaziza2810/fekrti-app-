// Pure rules of the paid investment (ameliorations.md §8): no database access, so they are unit-tested directly.
import { DELAYS } from './pricing.js'

export const RETRACTION_MS = DELAYS.retractionHours * 3600000
export const CONTEST_MS = DELAYS.contestHours * 3600000

/** Within 48 h of the payment, while the money is only reserved, the investor withdraws it with one click. */
export function canRetract(investment, now = Date.now()) {
  if (investment.status !== 'reserved' || investment.disputeOpenedAt) return false
  const paidAt = new Date(investment.createdAt || investment.date).getTime()
  return now - paidAt <= RETRACTION_MS
}

/** Once the first half is released, the owner has 72 h before the investor can challenge it. */
export function canDispute(investment, now = Date.now()) {
  if (investment.status !== 'released_1' || investment.disputeOpenedAt || !investment.firstReleaseAt) return false
  return now - new Date(investment.firstReleaseAt).getTime() <= CONTEST_MS
}

/** The commission is taken once, on the first release, from the frozen percentage (§7). */
export const commissionOn = (raisedMillimes, commissionPct) => Math.round((Number(raisedMillimes) * Number(commissionPct || 0)) / 100)
