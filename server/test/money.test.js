import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseStage, cardStatus, monthlyRevenue } from '../src/services/money.js'
import { DELAYS } from '../src/services/pricing.js'

const HOUR = 3600000
const DAY = 86400000
const at = (iso) => new Date(iso).getTime()

test('a reserved ticket is waiting, with no countdown (§8)', () => {
  assert.deepEqual(releaseStage({ status: 'reserved', firstReleaseAt: null }), { stage: 'waiting', endsAt: null })
})

test('the contest window is 72 h after the first release, then the second half is 30 days away', () => {
  const first = '2026-12-01T10:00:00Z'
  const start = at(first)
  const contest = releaseStage({ status: 'released_1', firstReleaseAt: first }, start + 10 * HOUR)
  assert.equal(contest.stage, 'contest')
  assert.equal(contest.endsAt, new Date(start + DELAYS.contestHours * HOUR).toISOString())

  const boundary = releaseStage({ status: 'released_1', firstReleaseAt: first }, start + DELAYS.contestHours * HOUR)
  assert.equal(boundary.stage, 'contest', 'the last instant of the window is still open')

  const after = releaseStage({ status: 'released_1', firstReleaseAt: first }, start + DELAYS.contestHours * HOUR + 1)
  assert.equal(after.stage, 'second_half')
  assert.equal(after.endsAt, new Date(start + DELAYS.secondHalfDays * DAY).toISOString())
})

test('a dispute stops the countdown, a cancelled ticket is closed, a fully released one is done', () => {
  const first = '2026-12-01T10:00:00Z'
  assert.deepEqual(releaseStage({ status: 'disputed', firstReleaseAt: first }, at(first) + HOUR), { stage: 'disputed', endsAt: null })
  assert.deepEqual(releaseStage({ status: 'cancelled', firstReleaseAt: null }, at(first)), { stage: 'closed', endsAt: null })
  assert.deepEqual(releaseStage({ status: 'refunded', firstReleaseAt: null }, at(first)), { stage: 'closed', endsAt: null })
  assert.deepEqual(releaseStage({ status: 'released_2', firstReleaseAt: first }, at(first) + 40 * DAY), { stage: 'done', endsAt: null })
})

test('a card stays valid until the end of its expiry month (§8)', () => {
  const card = { expiryMonth: 12, expiryYear: 2030 }
  assert.equal(cardStatus(card, new Date('2030-12-31T23:59:59Z')), 'valid')
  assert.equal(cardStatus(card, new Date('2031-01-01T00:00:00Z')), 'expired')
  assert.equal(cardStatus({}, new Date()), 'unknown')
})

test('revenue is grouped by month and type, over 12 months (§9)', () => {
  const now = new Date('2026-12-07T10:00:00Z')
  const payments = [
    { purpose: 'plan', amount: 40000, status: 'success', createdAt: '2026-12-02T09:00:00Z' },
    { purpose: 'projectFee', amount: 120000, status: 'success', createdAt: '2026-12-03T09:00:00Z' },
    { purpose: 'projectFee', amount: 120000, status: 'partially_refunded', createdAt: '2026-12-04T09:00:00Z' },
    { purpose: 'projectFee', amount: 80000, status: 'success', createdAt: '2026-11-10T09:00:00Z' },
    { purpose: 'investment', amount: 200000, status: 'success', createdAt: '2026-12-05T09:00:00Z' },
  ]
  const projects = [{ commissionMillimes: 12000, commissionChargedAt: '2026-12-05T12:00:00Z' }]
  const rows = monthlyRevenue(payments, projects, 12, now)

  assert.equal(rows.length, 12)
  assert.equal(rows[11].month, '2026-12')
  assert.equal(rows[0].month, '2026-01')
  assert.deepEqual(rows[11], { month: '2026-12', plans: 40000, fees: 180000, commissions: 12000, total: 232000 })
  assert.deepEqual(rows[10], { month: '2026-11', plans: 0, fees: 80000, commissions: 0, total: 80000 })
  assert.equal(rows[9].total, 0)
})
