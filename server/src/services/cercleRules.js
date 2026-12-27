// The Circle rules (Phase 3). Pure helpers, no database: 650 TND per year, large projects (>= 50 000 TND),
// minimum ticket 5 000 TND, 10 new members per quarter, and 20 % of every large project kept for other investors.
// Numbers come from CERCLE in pricing.js (admin settings can change them).
import { CERCLE } from './pricing.js'

export const CERCLE_STATUSES = ['pending', 'approved', 'active', 'rejected']
const MONTH_MS = 30 * 86400000
const HOUR_MS = 3600000

/** An active membership: paid, status active and not past its yearly end date. */
export const membershipActive = (m, now = new Date()) => Boolean(m && m.status === 'active' && m.expiresAt && new Date(m.expiresAt) > now)

/** Quarter key, e.g. 2026-Q4 (for the 10 new members per quarter limit). */
export const quarterOf = (date) => {
  const d = new Date(date)
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`
}

/** A paid membership lasts one year from the payment date. */
export function oneYearFrom(date) {
  const d = new Date(date)
  d.setFullYear(d.getFullYear() + 1)
  return d
}

/** A large project ("envergure") asks 50 000 TND or more. */
export const isEnvergure = (project) => Number(project?.amountNeeded || 0) >= CERCLE.envergureMinTnd

/** Minimum ticket on a large project: 5 000 TND for a Circle member, 1 000 TND for other investors; 0 otherwise. */
export const minTicketFor = (project, member) => {
  if (!isEnvergure(project)) return 0
  return member ? CERCLE.minTicketEnvergure : CERCLE.othersMinTicket
}

/** First 48 h of a large project belong to the Circle; it opens to every investor after that. */
export const earlyAccessEndsAt = (project) =>
  project?.publishedAt ? new Date(new Date(project.publishedAt).getTime() + CERCLE.earlyAccessHours * HOUR_MS) : null

/** The most Circle money one large project may hold: 80 % of the objective, so 20 % stays for other investors. */
export const cercleCap = (objective) => Math.floor((Number(objective || 0) * (100 - CERCLE.othersSharePct)) / 100)

/** Number of approvals already given this quarter (approved or active members decided in the same quarter). */
export const approvedThisQuarter = (memberships, now = new Date()) =>
  (memberships || []).filter((m) => m.decidedAt && ['approved', 'active'].includes(m.status) && quarterOf(m.decidedAt) === quarterOf(now)).length

/** Is one more member allowed this quarter? (10 new members per quarter.) */
export const canApproveThisQuarter = (approvedCount) => Number(approvedCount) < CERCLE.newPerQuarter

/** Can this investor ask to join? Verified, 3 confirmed investments, account at least 3 months old. */
export function joinRequirement({ user, confirmedCount, now = new Date() }) {
  if (!user?.isVerified) return { ok: false, reason: 'verified' }
  if (Number(confirmedCount) < CERCLE.minConfirmedInvestments) return { ok: false, reason: 'investments', min: CERCLE.minConfirmedInvestments }
  const months = user.createdAt ? Math.floor((now.getTime() - new Date(user.createdAt).getTime()) / MONTH_MS) : 0
  if (months < CERCLE.minMonths) return { ok: false, reason: 'months', min: CERCLE.minMonths }
  return { ok: true }
}
