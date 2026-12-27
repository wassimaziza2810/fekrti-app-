import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PLANS,
  PLAN_PRICES,
  INVESTOR_PLANS,
  FEE_TIERS,
  MIN_INVEST_TND,
  effectivePlan,
  investorLimits,
  projectFee,
  ownerPlan,
  commissionFor,
} from '../src/services/pricing.js'

const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)

test('fixed launch fee follows the objective tiers (§6)', () => {
  assert.equal(projectFee(6000).feeMillimes, 50000)
  assert.equal(projectFee(10000).feeMillimes, 50000) // the 10 000 boundary stays on the first tier
  assert.equal(projectFee(12000).feeMillimes, 80000)
  assert.equal(projectFee(50000).feeMillimes, 80000) // the 50 000 boundary stays on the second tier
  assert.equal(projectFee(120000).feeMillimes, 120000)
})

test('the fee is the same for every plan: no discount anywhere', () => {
  const fees = [6000, 25000, 120000].map((a) => projectFee(a).feeMillimes)
  assert.deepEqual(fees, [50000, 80000, 120000])
  assert.equal(FEE_TIERS.length, 3)
})

test('owner plans: 0 / 40 / 90 DT with a degressive commission (§7)', () => {
  assert.deepEqual(PLANS.map((p) => [p.id, p.price, p.commissionPct]), [
    ['basic', 0, 3],
    ['pro', 40000, 2],
    ['proplus', 90000, 1],
  ])
  for (const plan of PLANS) assert.equal(PLAN_PRICES[plan.id], plan.price)
})

test('investor plans: 0 / 40 / 60 DT and the §1 caps', () => {
  assert.deepEqual(INVESTOR_PLANS.map((p) => [p.id, p.price, p.maxPerInvest, p.maxTotal, p.maxProjects]), [
    ['basic', 0, 500, 1500, 3],
    ['pro', 40000, 2000, 8000, 10],
    ['proplus', 60000, 10000, 40000, null],
  ])
})

test('effectivePlan drops an expired paid plan back to basic', () => {
  assert.equal(effectivePlan({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(3) }), 'pro')
  assert.equal(effectivePlan({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(-1) }), 'basic')
  assert.equal(effectivePlan({ subscriptionPlan: 'proplus', planExpiresAt: null }), 'basic')
  assert.equal(effectivePlan(null), 'basic')
})

test('investorLimits and ownerPlan follow the effective plan', () => {
  const active = investorLimits({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(10) })
  assert.equal(active.id, 'pro')
  assert.equal(active.maxPerInvest, 2000)
  assert.equal(active.maxTotal, 8000)
  const expired = investorLimits({ subscriptionPlan: 'proplus', planExpiresAt: daysFromNow(-2) })
  assert.equal(expired.id, 'basic')
  assert.equal(expired.maxPerInvest, 500)
  assert.equal(ownerPlan({ subscriptionPlan: 'proplus', planExpiresAt: daysFromNow(5) }).commissionPct, 1)
  assert.equal(ownerPlan({}).commissionPct, 3)
})

test('minimum investment is 100 TND', () => {
  assert.equal(MIN_INVEST_TND, 100)
})

test('commission uses the frozen percentage, otherwise the owner plan in force', () => {
  assert.equal(commissionFor({ commissionPct: 2 }, 1000).millimes, 20000)
  assert.equal(commissionFor({ owner: { subscriptionPlan: 'proplus', planExpiresAt: daysFromNow(5) } }, 1000).millimes, 10000)
  assert.equal(commissionFor({ owner: {} }, 1000).millimes, 30000)
  // an expired paid plan falls back to the Basic 3 %
  assert.equal(commissionFor({ owner: { subscriptionPlan: 'pro', planExpiresAt: daysFromNow(-1) } }, 1000).millimes, 30000)
})
