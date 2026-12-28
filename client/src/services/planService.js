import api from './api'

/**
 * Plans and fees (brief v3 §7).
 * The single source of truth is server/src/services/pricing.js, served by GET /api/pricing and loaded at boot
 * (loadPricing, called from App). FALLBACK only covers the first paint and an unreachable API.
 */
const FALLBACK = {
  // Owner plans: price + commission on funds raised (§7). The plan never touches the ranking (§3).
  plans: [
    { id: 'basic', price: 40, commissionPct: 1, reviewSlots: null, stats: 'simple' },
    { id: 'pro', price: 70, commissionPct: 2, reviewSlots: 1, stats: 'detailed', popular: true },
    { id: 'proplus', price: 100, commissionPct: 3, reviewSlots: 3, stats: 'comparison' },
  ],
  // Investor plans only set amounts (§1): every investor sees every project.
  investorPlans: [
    { id: 'basic', price: 40, maxPerInvest: 500, maxTotal: 1500, maxProjects: 3 },
    { id: 'pro', price: 70, maxPerInvest: 2000, maxTotal: 8000, maxProjects: 10, popular: true },
    { id: 'proplus', price: 100, maxPerInvest: 10000, maxTotal: 40000, maxProjects: null },
  ],
  // Fixed launch fee by objective (§6): 50 / 80 / 120 DT, the same for every plan.
  feeTiers: [
    { upToTnd: 10000, feeMillimes: 50000 },
    { upToTnd: 50000, feeMillimes: 80000 },
    { upToTnd: null, feeMillimes: 120000 },
  ],
  delays: { collectionDays: 90, retractionHours: 48, contestHours: 72, secondHalfDays: 30 },
  reserve: { pct: 30, smallTicketMax: 500, releaseAtPct: 80, releaseAtDay: 81 },
  maxPerProjectPct: 40,
  minInvest: 100,
  fundingWindowDays: 90,
}

// Mutable module state: applyPricing() refreshes these in place so every importer sees the server's values.
export const PLANS = FALLBACK.plans.map((p) => ({ ...p }))
export const INVESTOR_PLANS = FALLBACK.investorPlans.map((p) => ({ ...p }))
export const PLAN_PRICES_TND = {} // id -> TND, kept in sync with PLANS (Atelier reads this)
export const FEE_TIERS = FALLBACK.feeTiers.map((t) => ({ ...t }))
export const DELAYS = { ...FALLBACK.delays }
export const RESERVE = { ...FALLBACK.reserve }
export let MAX_PER_PROJECT_PCT = FALLBACK.maxPerProjectPct
export let MIN_INVEST_TND = FALLBACK.minInvest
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
  if (data.feeTiers?.length) FEE_TIERS.splice(0, FEE_TIERS.length, ...data.feeTiers)
  if (data.delays) Object.assign(DELAYS, data.delays)
  if (data.reserve) Object.assign(RESERVE, data.reserve)
  if (data.maxPerProjectPct) MAX_PER_PROJECT_PCT = data.maxPerProjectPct
  if (data.minInvest) MIN_INVEST_TND = data.minInvest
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

/** Fixed launch fee in TND for an objective: same tier for every plan (§6). `planId` is kept for callers. */
export function feeFor(amountNeeded) {
  const amount = Number(amountNeeded || 0)
  const tier = FEE_TIERS.find((t) => t.upToTnd === null || amount <= t.upToTnd) || FEE_TIERS[FEE_TIERS.length - 1]
  return { amount, fee: tier.feeMillimes / 1000, tier: FEE_TIERS.indexOf(tier), upToTnd: tier.upToTnd }
}

/** What the investor's plan allows right now (investment ceiling per project, total and project count). */
export const investorLimits = (user) => planById(effectivePlan(user), 'investor')

export const showsAds = (user) => user?.role === 'owner' && effectivePlan(user) === 'basic'
