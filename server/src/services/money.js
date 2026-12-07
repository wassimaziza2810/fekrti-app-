// Admin money screen (§9): pure rules, no database access, so they are unit-tested directly.
// The delays come from pricing.js, the same ones the release job and the investor windows use.
import { DELAYS } from './pricing.js'
import { commissionThisMonth, monthKey, revenueAmount } from './dashboard.js'

const HOUR = 3600000
const DAY = 86400000
export const CONTEST_MS = DELAYS.contestHours * HOUR
export const SECOND_HALF_MS = DELAYS.secondHalfDays * DAY

/**
 * Where a ticket stands in the two-step release (§8):
 * waiting (money held) -> contest (72 h after the first release) -> second_half (30 days) -> done.
 * A dispute or a retraction closes the countdown.
 */
export function releaseStage(investment, now = Date.now()) {
  const t = now instanceof Date ? now.getTime() : Number(now)
  if (['cancelled', 'refunded'].includes(investment.status)) return { stage: 'closed', endsAt: null }
  if (investment.status === 'disputed') return { stage: 'disputed', endsAt: null }
  if (!investment.firstReleaseAt || investment.status === 'reserved') return { stage: 'waiting', endsAt: null }
  if (investment.status === 'released_2') return { stage: 'done', endsAt: null }
  const first = new Date(investment.firstReleaseAt).getTime()
  const contestEnd = first + CONTEST_MS
  if (t <= contestEnd) return { stage: 'contest', endsAt: new Date(contestEnd).toISOString() }
  return { stage: 'second_half', endsAt: new Date(first + SECOND_HALF_MS).toISOString() }
}

/** A card is valid until the end of its expiry month. */
export function cardStatus(card, now = new Date()) {
  const month = Number(card?.expiryMonth)
  const year = Number(card?.expiryYear)
  if (!month || !year) return 'unknown'
  const t = now instanceof Date ? now.getTime() : Number(now)
  return t < Date.UTC(year, month, 1) ? 'valid' : 'expired'
}

/** Revenue by month and type over the last `months` months: plans, fixed fees, commissions (§9). */
export function monthlyRevenue(payments, projects, months = 12, now = new Date()) {
  const rows = []
  for (let i = months - 1; i >= 0; i -= 1) {
    const month = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)))
    const ofMonth = payments.filter((p) => monthKey(p.createdAt) === month)
    const plans = ofMonth.filter((p) => p.purpose === 'plan').reduce((sum, p) => sum + revenueAmount(p), 0)
    const fees = ofMonth.filter((p) => p.purpose === 'projectFee').reduce((sum, p) => sum + revenueAmount(p), 0)
    const commissions = commissionThisMonth(projects, month)
    rows.push({ month, plans, fees, commissions, total: plans + fees + commissions })
  }
  return rows
}
