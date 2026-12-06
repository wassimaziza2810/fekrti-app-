import api from './api'

/**
 * Plans and fees (brief v3 §7).
 * The single source of truth is server/src/services/pricing.js, served by GET /api/pricing and loaded at boot
 * (loadPricing, called from App). FALLBACK only covers the first paint and an unreachable API.
 */
const FALLBACK = {
  plans: [
    { id: 'basic', price: 0, discount: 10, topRank: 50, newsletter: true, priorityReview: false, noAds: false, offers: false },
    { id: 'pro', price: 120, discount: 20, topRank: 20, newsletter: true, priorityReview: true, noAds: true, offers: false, popular: true },
    { id: 'proplus', price: 160, discount: 30, topRank: 10, newsletter: true, priorityReview: true, noAds: true, offers: true },
  ],
  // Investors subscribe to reach projects, invest up to a total, and get offers / verification perks.
  investorPlans: [
    { id: 'basic', price: 200, maxProjects: 5, maxInvest: 10000, offersDiscount: 0, newsletter: true, instantVerification: false, verificationFee: 0 },
    { id: 'pro', price: 250, maxProjects: 10, maxInvest: 20000, offersDiscount: 10, newsletter: true, instantVerification: true, verificationFee: 10, popular: true },
    { id: 'proplus', price: 300, maxProjects: 20, maxInvest: 30000, offersDiscount: 20, newsletter: true, instantVerification: true, verificationFee: 0 },
  ],
  feeRate: 0.0001,
  feeMinTnd: 25,
  fundingWindowDays: 90,
}

// Mutable module state: applyPricing() refreshes these in place so every importer sees the server's values.
export const PLANS = FALLBACK.plans.map((p) => ({ ...p }))
export const INVESTOR_PLANS = FALLBACK.investorPlans.map((p) => ({ ...p }))
export const PLAN_PRICES_TND = {} // id -> TND, kept in sync with PLANS (Atelier reads this)
export let FEE_RATE = FALLBACK.feeRate
export let FEE_MIN_TND = FALLBACK.feeMinTnd
export let FUNDING_WINDOW_DAYS = FALLBACK.fundingWindowDays

function syncPrices() {
  for (const key of Object.keys(PLAN_PRICES_TND)) delete PLAN_PRICES_TND[key]
  for (const p of PLANS) PLAN_PRICES_TND[p.id] = p.price
}
syncPrices()

/** Replace the catalog with the server's payload (prices arrive in millimes). */
export function applyPricing(data) {
  if (!data?.plans?.length) return
  PLANS.splice(0, PLANS.length, ...data.plans.map((p) => ({ ...p, price: Number(p.price || 0) / 1000 })))
  if (data.investorPlans?.length) {
    INVESTOR_PLANS.splice(0, INVESTOR_PLANS.length, ...data.investorPlans.map((p) => ({ ...p, price: Number(p.price || 0) / 1000, verificationFee: Number(p.verificationFee || 0) / 1000 })))
  }
  if (data.feeRate) FEE_RATE = data.feeRate
  if (data.feeMin) FEE_MIN_TND = data.feeMin / 1000
  if (data.fundingWindowDays) FUNDING_WINDOW_DAYS = data.fundingWindowDays
  syncPrices()
}

/** Called once at boot. Never throws: the fallback keeps the UI usable when the API is down. */
export async function loadPricing() {
  try {
    const { data } = await api.get('/pricing')
    applyPricing(data)
    return data
  } catch {
    return null
  }
}

/** The catalog for a role: owner plans by default, investor plans for investors. */
export const plansFor = (role) => (role === 'investor' ? INVESTOR_PLANS : PLANS)
export const planById = (id, role = 'owner') => plansFor(role).find((p) => p.id === id) || plansFor(role)[0]

/** The plan whose benefits apply right now: an expired paid plan counts as Basic (mirrors the server). */
export const effectivePlan = (user) => {
  const plan = user?.subscriptionPlan || 'basic'
  if (plan === 'basic') return 'basic'
  return user?.planExpiresAt && new Date(user.planExpiresAt) > new Date() ? plan : 'basic'
}

/** Project fee breakdown in TND: max(minimum, amount × 0.01%) then the plan discount (millimes rounding like the server). */
export function feeFor(amountNeeded, planId = 'basic') {
  const byRate = Math.round(Number(amountNeeded || 0) * 1000 * FEE_RATE) / 1000
  const base = Math.max(FEE_MIN_TND, byRate)
  const discount = planById(planId).discount
  const total = Math.round(base * (100 - discount) * 10) / 1000
  return { amount: Number(amountNeeded || 0), byRate, min: FEE_MIN_TND, base, discount, discountAmount: Math.round((base - total) * 1000) / 1000, total, usesMin: byRate < FEE_MIN_TND }
}

/** What the investor's plan allows right now (limits, offers discount, instant verification). */
export const investorLimits = (user) => planById(effectivePlan(user), 'investor')

export const showsAds = (user) => user?.role === 'owner' && effectivePlan(user) === 'basic'
