import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULTS, mergeSettings, validateSetting, applySettings, settings } from '../src/services/settings.js'
import { PLANS, INVESTOR_PLANS, DELAYS, CERCLE, projectFee } from '../src/services/pricing.js'

const row = (id, key, value, effectiveAt) => ({ id, key, value, effectiveAt })

test('without any row the compiled defaults apply', () => {
  assert.deepEqual(mergeSettings([], DEFAULTS()), DEFAULTS())
  assert.equal(DEFAULTS().ownerPlans.find((p) => p.id === 'pro').price, 40000)
})

test('the newest row in force wins, a future-dated one waits for its date', () => {
  const now = new Date('2026-12-07T10:00:00Z')
  const rows = [
    row(1, 'ownerPlans', [{ id: 'basic', price: 0, commissionPct: 3 }, { id: 'pro', price: 45000, commissionPct: 2 }, { id: 'proplus', price: 90000, commissionPct: 1 }], '2026-12-01T00:00:00Z'),
    row(2, 'ownerPlans', [{ id: 'basic', price: 0, commissionPct: 3 }, { id: 'pro', price: 50000, commissionPct: 2 }, { id: 'proplus', price: 90000, commissionPct: 1 }], '2027-01-01T00:00:00Z'),
  ]
  const merged = mergeSettings(rows, DEFAULTS(), now)
  assert.equal(merged.ownerPlans.find((p) => p.id === 'pro').price, 45000)
  assert.equal(merged.rules.retractionHours, 48, 'untouched blocks keep their default')

  const later = mergeSettings(rows, DEFAULTS(), new Date('2027-01-02T00:00:00Z'))
  assert.equal(later.ownerPlans.find((p) => p.id === 'pro').price, 50000)
})

test('applying a change updates the live objects every module reads (§9)', () => {
  const before = PLANS.find((p) => p.id === 'pro').price
  const values = DEFAULTS()
  values.ownerPlans = values.ownerPlans.map((p) => (p.id === 'pro' ? { ...p, price: 55000 } : p))
  values.rules = { ...values.rules, retractionHours: 24 }
  values.feeTiers = values.feeTiers.map((t, i) => (i === 0 ? { ...t, feeTnd: 60 } : t))
  applySettings(values)
  assert.equal(PLANS.find((p) => p.id === 'pro').price, 55000)
  assert.equal(DELAYS.retractionHours, 24)
  assert.equal(projectFee(5000).feeTnd, 60)
  assert.equal(settings().rules.retractionHours, 24)

  // Put the compiled values back so the other suites are not affected by the order.
  const restored = DEFAULTS()
  restored.ownerPlans = restored.ownerPlans.map((p) => (p.id === 'pro' ? { ...p, price: before } : p))
  applySettings(restored)
  assert.equal(PLANS.find((p) => p.id === 'pro').price, before)
})

test('a plan can never have a per-investment cap above its total cap', () => {
  const value = DEFAULTS().investorPlans.map((p) => (p.id === 'pro' ? { ...p, maxPerInvest: 9000, maxTotal: 8000 } : p))
  assert.deepEqual(validateSetting('investorPlans', value), { 'investorPlans.caps': 'invalid' })
})

test('fee tiers must stay ordered, with an open last tier', () => {
  const ok = validateSetting('feeTiers', DEFAULTS().feeTiers)
  assert.deepEqual(ok, {})
  const unordered = [{ upToTnd: 50000, feeTnd: 50 }, { upToTnd: 10000, feeTnd: 80 }, { upToTnd: null, feeTnd: 120 }]
  assert.deepEqual(validateSetting('feeTiers', unordered), { 'feeTiers.upToTnd': 'invalid' })
  const closed = [{ upToTnd: 10000, feeTnd: 50 }, { upToTnd: 50000, feeTnd: 80 }, { upToTnd: 90000, feeTnd: 120 }]
  assert.deepEqual(validateSetting('feeTiers', closed), { 'feeTiers.upToTnd': 'invalid' })
})

test('the delays and percentages are checked', () => {
  assert.deepEqual(validateSetting('rules', DEFAULTS().rules), {})
  assert.deepEqual(validateSetting('rules', { ...DEFAULTS().rules, maxPerProjectPct: 0 }), { 'rules.pct': 'invalid' })
  assert.deepEqual(validateSetting('rules', { ...DEFAULTS().rules, reservePct: 120 }), { 'rules.pct': 'invalid' })
  assert.deepEqual(validateSetting('rules', { ...DEFAULTS().rules, retractionHours: 96, contestHours: 72 }), { 'rules.hours': 'invalid' })
  assert.deepEqual(validateSetting('nope', {}), { key: 'invalid' })
})

test('the Cercle contribution and thresholds are checked', () => {
  assert.deepEqual(validateSetting('cercle', DEFAULTS().cercle), {})
  assert.deepEqual(validateSetting('cercle', { ...DEFAULTS().cercle, minTicketEnvergure: 60000 }), { 'cercle.minTicketEnvergure': 'invalid' })
  assert.deepEqual(validateSetting('cercle', { ...DEFAULTS().cercle, contributionTnd: -1 }), { 'cercle.contributionTnd': 'invalid' })
  assert.equal(DEFAULTS().cercle.minTotalInvestedTnd, 50000)
  assert.deepEqual(validateSetting('cercle', { ...DEFAULTS().cercle, minTotalInvestedTnd: -1 }), { 'cercle.minTotalInvestedTnd': 'invalid' })
  assert.deepEqual(validateSetting('cercle', { ...DEFAULTS().cercle, minTotalInvestedTnd: 25000 }), {})
})

test('changing the Cercle entry threshold updates the live value and can be restored', () => {
  const before = CERCLE.minTotalInvestedTnd
  const values = DEFAULTS()
  values.cercle = { ...values.cercle, minTotalInvestedTnd: 75000 }
  applySettings(values)
  assert.equal(CERCLE.minTotalInvestedTnd, 75000)
  assert.equal(settings().cercle.minTotalInvestedTnd, 75000)
  applySettings(DEFAULTS())
  assert.equal(CERCLE.minTotalInvestedTnd, before)
})

test('the owner plans keep their three ids and the degressive commission range', () => {
  const wrongId = DEFAULTS().ownerPlans.map((p, i) => (i === 0 ? { ...p, id: 'free' } : p))
  assert.deepEqual(validateSetting('ownerPlans', wrongId), { 'ownerPlans.id': 'invalid' })
  const tooMuch = DEFAULTS().ownerPlans.map((p, i) => (i === 0 ? { ...p, commissionPct: 101 } : p))
  assert.deepEqual(validateSetting('ownerPlans', tooMuch), { 'ownerPlans.commissionPct': 'invalid' })
})

void INVESTOR_PLANS
