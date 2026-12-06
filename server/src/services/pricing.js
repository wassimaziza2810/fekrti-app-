// Prices and fees (brief v3 §7). Amounts in integer millimes (1 TND = 1000).
// This file is the single source of truth for the plan catalog and the project fee: GET /api/pricing serves it
// to the client (client/src/services/planService.js), which keeps only a first-paint fallback.
export const PLAN_DAYS = 30
export const PLANS = [
  { id: 'basic', price: 0, discount: 10, topRank: 50, newsletter: true, priorityReview: false, noAds: false, offers: false },
  { id: 'pro', price: 120000, discount: 20, topRank: 20, newsletter: true, priorityReview: true, noAds: true, offers: false, popular: true },
  { id: 'proplus', price: 160000, discount: 30, topRank: 10, newsletter: true, priorityReview: true, noAds: true, offers: true },
]
export const PAID_PLANS = PLANS.filter((p) => p.price > 0).map((p) => p.id)
export const PLAN_PRICES = Object.fromEntries(PLANS.map((p) => [p.id, p.price]))
export const PLAN_DISCOUNT = Object.fromEntries(PLANS.map((p) => [p.id, p.discount]))
// ---- investor subscriptions ----
// A plan sets how many projects an investor can reach with an interest, the total they may invest, the discount
// they get on special offers, and how fast their identity is verified. Prices in millimes, maxInvest in TND.
export const INVESTOR_PLANS = [
  { id: 'basic', price: 200000, maxProjects: 5, maxInvest: 10000, offersDiscount: 0, newsletter: true, instantVerification: false, verificationFee: 0 },
  { id: 'pro', price: 250000, maxProjects: 10, maxInvest: 20000, offersDiscount: 10, newsletter: true, instantVerification: true, verificationFee: 10000, popular: true },
  { id: 'proplus', price: 300000, maxProjects: 20, maxInvest: 30000, offersDiscount: 20, newsletter: true, instantVerification: true, verificationFee: 0 },
]
export const INVESTOR_PLAN_IDS = INVESTOR_PLANS.map((p) => p.id)
export const investorPlanById = (id) => INVESTOR_PLANS.find((p) => p.id === id) || INVESTOR_PLANS[0]

/** What the investor's current plan allows (an expired plan falls back to Basic, like effectivePlan). */
export function investorLimits(user) {
  return investorPlanById(effectivePlan(user))
}

/** What an investor may do right now, independent of the plan catalog. */
export const investorLimitsFor = (user) => investorLimits(user)

export const FEE_RATE = 0.0001 // 0.01% of the amount asked
export const feeMinMillimes = () => (Number(process.env.PROJECT_FEE_MIN_TND) || 25) * 1000

/**
 * The plan whose benefits apply right now. A paid plan stops counting the moment planExpiresAt passes, so the
 * fee discount, the admin queue priority and the ads never depend on the daily job having run.
 */
export function effectivePlan(user) {
  const plan = user?.subscriptionPlan || 'basic'
  if (plan === 'basic') return 'basic'
  return user?.planExpiresAt && new Date(user.planExpiresAt) > new Date() ? plan : 'basic'
}

/** Project fee: max(minimum, amount × 0.01%) − plan discount. Everything in millimes, rounded once. */
export function projectFee(amountNeededTnd, plan = 'basic') {
  const byRate = Math.round(Number(amountNeededTnd) * 1000 * FEE_RATE)
  const base = Math.max(feeMinMillimes(), byRate)
  const discount = PLAN_DISCOUNT[plan] ?? PLAN_DISCOUNT.basic
  const total = Math.round((base * (100 - discount)) / 100)
  return { byRate, min: feeMinMillimes(), base, discount, total }
}
