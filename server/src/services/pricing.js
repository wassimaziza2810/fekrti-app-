// Prices, limits, fees and delays (docs/ameliorations.md §1, §2, §5, §6, §7, §8).
// This file is the single source of truth: GET /api/pricing serves it to the client
// (client/src/services/planService.js keeps only a first-paint fallback).
// Amounts are integer millimes (1 TND = 1000) unless the name says Tnd.
export const PLAN_DAYS = 30

// ---- owner (porteur) plans: monthly price + commission on funds actually raised (§7) ----
// The plan never touches the ranking (§3): no rank, no visibility, no badge here.
export const PLANS = [
  { id: 'basic', price: 0, commissionPct: 3, reviewSlots: 1, stats: 'simple' },
  { id: 'pro', price: 40000, commissionPct: 2, reviewSlots: 3, stats: 'detailed', popular: true },
  { id: 'proplus', price: 90000, commissionPct: 1, reviewSlots: null, stats: 'comparison' },
]
export const PAID_PLANS = PLANS.filter((p) => p.price > 0).map((p) => p.id)
export const PLAN_PRICES = Object.fromEntries(PLANS.map((p) => [p.id, p.price]))
export const ownerPlanById = (id) => PLANS.find((p) => p.id === id) || PLANS[0]

// ---- investor plans: the plan only sets amounts, never access to a project (§1) ----
// Every investor sees every project; these limits protect a beginner and cap the risk.
export const MIN_INVEST_TND = 100
export const INVESTOR_PLANS = [
  { id: 'basic', price: 0, maxPerInvest: 500, maxTotal: 1500, maxProjects: 3, alerts: false, analytics: false },
  { id: 'pro', price: 40000, maxPerInvest: 2000, maxTotal: 8000, maxProjects: 10, alerts: true, analytics: false, popular: true },
  { id: 'proplus', price: 60000, maxPerInvest: 10000, maxTotal: 40000, maxProjects: null, alerts: true, analytics: true },
]
export const INVESTOR_PLAN_IDS = INVESTOR_PLANS.map((p) => p.id)
export const investorPlanById = (id) => INVESTOR_PLANS.find((p) => p.id === id) || INVESTOR_PLANS[0]
// Investing plan "Pro" (the third one) needs a verified profile and 3 confirmed investments (§1).
export const PRO_MIN_CONFIRMED_INVESTMENTS = 3

// ---- fixed launch fee, paid at approval, by objective asked (§6) ----
// ≤ 10 000 TND → 50 DT · 10 001 to 50 000 TND → 80 DT · beyond → 120 DT. Same for every plan.
export const FEE_TIERS = [
  { upToTnd: 10000, feeMillimes: 50000 },
  { upToTnd: 50000, feeMillimes: 80000 },
  { upToTnd: null, feeMillimes: 120000 },
]

/** The fixed fee for an objective in TND: { feeMillimes, feeTnd, tier }. */
export function projectFee(amountNeededTnd) {
  const amount = Number(amountNeededTnd) || 0
  const tier = FEE_TIERS.find((t) => t.upToTnd === null || amount <= t.upToTnd) || FEE_TIERS[FEE_TIERS.length - 1]
  return { amount, feeMillimes: tier.feeMillimes, feeTnd: tier.feeMillimes / 1000, tier: FEE_TIERS.indexOf(tier) }
}

// ---- commission on funds actually raised, only when the objective is reached (§6) ----
/** Commission owed for a project: percentage frozen at approval × funds raised, in millimes. */
export function commissionFor(project, raisedTnd) {
  const pct = Number(project?.commissionPct ?? ownerPlanById(effectivePlan(project?.owner)).commissionPct) || 0
  const raised = Number(raisedTnd) || 0
  return { pct, raised, millimes: Math.round((raised * pct * 1000) / 100) }
}

// ---- delays (§8) ----
export const DELAYS = {
  collectionDays: 90, // visible for 90 days
  retractionHours: 48, // investor may withdraw while the project is not funded
  contestHours: 72, // challenge window once the objective is reached
  secondHalfDays: 30, // owner's delay to publish the first update
  reviewDays: 5, // working days for a project review (admin target)
  recheckDays: 3, // working days for an identity re-check
  cercleDays: 10, // days to answer a Cercle application
}

// ---- protection of small investors inside each project (§1) ----
export const RESERVE = { pct: 30, smallTicketMax: 500, releaseAtPct: 80, releaseAtDay: 81 }
export const MAX_PER_PROJECT_PCT = 40 // one investor may never hold more than 40 % of a project

// ---- the Cercle (§2): values only, the membership flows land in their own phase ----
export const CERCLE = {
  contributionMillimes: 650000, // 650 DT per year, due at confirmation, never to enter
  trialMonths: 3,
  trialMaxPerInvest: 10000,
  trialMaxTotal: 50000,
  memberMaxPerInvest: 25000, // envergure projects only
  memberMaxTotal: 150000,
  newPerQuarter: 10,
  initialMembers: 50,
  envergureMinTnd: 50000, // a project of 50 000 DT or more is "envergure"
  minTicketEnvergure: 5000,
  othersSharePct: 20, // share of an envergure project kept for Actif/Pro plans
  othersMinTicket: 1000,
  earlyAccessHours: 48, // week-ends excluded
  minTotalInvestedTnd: 50000, // confirmed investments in total needed before an investor can ask to join
}

/**
 * The plan whose benefits apply right now. A paid plan stops counting the moment planExpiresAt passes, so the
 * commission, the review slots and the investor limits never depend on the daily job having run.
 */
export function effectivePlan(user) {
  const plan = user?.subscriptionPlan || 'basic'
  if (plan === 'basic') return 'basic'
  return user?.planExpiresAt && new Date(user.planExpiresAt) > new Date() ? plan : 'basic'
}

/** What the investor's current plan allows (an expired plan falls back to the free one). */
export const investorLimits = (user) => investorPlanById(effectivePlan(user))

/** What the owner's current plan brings (commission, review slots, statistics). */
export const ownerPlan = (user) => ownerPlanById(effectivePlan(user))
