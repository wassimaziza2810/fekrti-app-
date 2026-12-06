import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PLANS,
  PLAN_PRICES,
  INVESTOR_PLANS,
  effectivePlan,
  investorLimits,
  projectFee,
  FEE_RATE,
} from '../src/services/pricing.js'

const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)

test('projectFee applies the 25 TND floor below the rate threshold', () => {
  process.env.PROJECT_FEE_MIN_TND = '25'
  const fee = projectFee(1000, 'basic') // 1000 TND × 0.01% = 0.10 TND → floor wins
  assert.equal(fee.base, 25000)
  assert.equal(fee.discount, 10)
  assert.equal(fee.total, 22500)
})

test('projectFee grows with the rate above the floor', () => {
  process.env.PROJECT_FEE_MIN_TND = '25'
  const fee = projectFee(1_000_000, 'pro') // 100 000 millimes −20 %
  assert.equal(fee.byRate, 100000)
  assert.equal(fee.base, 100000)
  assert.equal(fee.discount, 20)
  assert.equal(fee.total, 80000)
})

test('projectFee discounts Pro+ by 30 % and always rounds once', () => {
  process.env.PROJECT_FEE_MIN_TND = '25'
  const fee = projectFee(333_333, 'proplus')
  assert.equal(fee.total, Math.round((fee.base * 70) / 100))
  assert.equal(Number.isInteger(fee.total), true)
  assert.equal(fee.min, 25000)
})

test('projectFee honours PROJECT_FEE_MIN_TND', () => {
  process.env.PROJECT_FEE_MIN_TND = '40'
  assert.equal(projectFee(10, 'basic').min, 40000)
  delete process.env.PROJECT_FEE_MIN_TND
})

test('FEE_RATE is 0.01 %', () => {
  assert.equal(FEE_RATE, 0.0001)
})

test('effectivePlan drops an expired paid plan back to basic', () => {
  assert.equal(effectivePlan({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(3) }), 'pro')
  assert.equal(effectivePlan({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(-1) }), 'basic')
  assert.equal(effectivePlan({ subscriptionPlan: 'proplus', planExpiresAt: null }), 'basic')
  assert.equal(effectivePlan(null), 'basic')
})

test('investorLimits follow the effective plan', () => {
  const pro = investorLimits({ subscriptionPlan: 'pro', planExpiresAt: daysFromNow(10) })
  assert.equal(pro.id, 'pro')
  assert.equal(pro.maxProjects, 10)
  const expired = investorLimits({ subscriptionPlan: 'proplus', planExpiresAt: daysFromNow(-2) })
  assert.equal(expired.id, 'basic')
  assert.equal(expired.maxInvest, 10000)
  assert.equal(investorLimits({}).id, 'basic')
})

test('catalog is consistent: ids, prices and discounts stay in sync', () => {
  assert.deepEqual(PLANS.map((p) => p.id), ['basic', 'pro', 'proplus'])
  for (const plan of PLANS) assert.equal(PLAN_PRICES[plan.id], plan.price)
  assert.equal(PLANS[0].price, 0)
  assert.deepEqual(INVESTOR_PLANS.map((p) => p.id), ['basic', 'pro', 'proplus'])
  for (const plan of INVESTOR_PLANS) assert.ok(plan.price > 0)
})
