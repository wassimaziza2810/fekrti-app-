import test from 'node:test'
import assert from 'node:assert/strict'
import {
  membershipActive, quarterOf, oneYearFrom, isEnvergure, minTicketFor, earlyAccessEndsAt, cercleCap,
  approvedThisQuarter, canApproveThisQuarter, joinRequirement,
} from '../src/services/cercleRules.js'
import { checkInvestment } from '../src/services/investmentRules.js'
import { CERCLE } from '../src/services/pricing.js'

const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)
const user = (plan = 'basic', over = {}) => ({ subscriptionPlan: plan, planExpiresAt: plan === 'basic' ? null : daysFromNow(10), isVerified: true, createdAt: daysFromNow(-120), ...over })
const stats = (over = {}) => ({ myTotal: 0, myProjects: 1, myInProject: 0, projectRaised: 0, projectFromSmall: 0, projectFromLarge: 0, ...over })
const large = (over = {}) => ({ id: 'p1', status: 'approved', publishedAt: daysFromNow(-3), amountNeeded: 100000, ...over }) // 100 000 TND: large project
const small = (over = {}) => ({ id: 'p2', status: 'approved', publishedAt: daysFromNow(-3), amountNeeded: 8000, ...over })

test('a membership is active only when paid, active and before its yearly end', () => {
  const now = new Date('2026-12-27T10:00:00Z')
  assert.equal(membershipActive({ status: 'active', expiresAt: new Date('2027-01-01T00:00:00Z') }, now), true)
  assert.equal(membershipActive({ status: 'active', expiresAt: new Date('2026-12-01T00:00:00Z') }, now), false, 'expired')
  assert.equal(membershipActive({ status: 'approved', expiresAt: new Date('2027-01-01T00:00:00Z') }, now), false, 'not paid yet')
  assert.equal(membershipActive(null, now), false)
  assert.equal(membershipActive({ status: 'active' }, now), false, 'no end date')
})

test('one year from a date keeps the day', () => {
  assert.equal(oneYearFrom(new Date('2026-12-27T10:00:00Z')).toISOString(), '2027-12-27T10:00:00.000Z')
})

test('quarters and the 10 new members per quarter limit', () => {
  assert.equal(quarterOf(new Date('2026-01-15T00:00:00Z')), '2026-Q1')
  assert.equal(quarterOf(new Date('2026-12-27T00:00:00Z')), '2026-Q4')
  const now = new Date('2026-12-27T00:00:00Z')
  const rows = [
    ...Array.from({ length: 9 }, () => ({ status: 'active', decidedAt: new Date('2026-10-02T00:00:00Z') })),
    { status: 'approved', decidedAt: new Date('2026-11-15T00:00:00Z') },
    { status: 'active', decidedAt: new Date('2026-09-30T00:00:00Z') }, // previous quarter: not counted
    { status: 'rejected', decidedAt: new Date('2026-12-01T00:00:00Z') }, // refused: not counted
    { status: 'pending' }, // not decided: not counted
  ]
  assert.equal(approvedThisQuarter(rows, now), 10)
  assert.equal(canApproveThisQuarter(9), true)
  assert.equal(canApproveThisQuarter(10), false)
})

test('a large project starts at 50 000 TND: 5 000 TND minimum for members, 1 000 TND for other investors', () => {
  assert.equal(isEnvergure(large()), true)
  assert.equal(isEnvergure({ amountNeeded: 50000 }), true)
  assert.equal(isEnvergure(small()), false)
  assert.equal(minTicketFor(large(), true), 5000)
  assert.equal(minTicketFor(large(), false), 1000)
  assert.equal(minTicketFor(small(), true), 0)
  assert.equal(cercleCap(100000), 80000) // 20 % kept for other investors
})

test('the first 48 h of a large project belong to the Circle', () => {
  const fresh = large({ publishedAt: new Date('2026-12-27T00:00:00Z') })
  assert.equal(earlyAccessEndsAt(fresh).toISOString(), '2026-12-29T00:00:00.000Z')
  assert.equal(earlyAccessEndsAt({ amountNeeded: 50000, publishedAt: null }), null)
})

test('on a large project a small ticket is refused to everyone: 5 000 TND for a member, 1 000 TND for others', () => {
  const member = checkInvestment({ user: user('basic'), project: large(), amount: 2000, stats: stats(), cercle: { member: true, cercleRaised: 0 } })
  assert.equal(member.code, 'INVEST_CERCLE_MIN')
  assert.equal(member.fields.min, 5000)
  const belowGlobal = checkInvestment({ user: user('basic'), project: large(), amount: 99, stats: stats(), cercle: { member: false, cercleRaised: 0 } })
  assert.equal(belowGlobal.code, 'INVEST_MIN', 'the global 100 TND minimum still runs first')
  const other = checkInvestment({ user: user('basic'), project: large(), amount: 500, stats: stats(), cercle: { member: false, cercleRaised: 0 } })
  assert.equal(other.code, 'INVEST_CERCLE_MIN')
  assert.equal(other.fields.min, 1000)
  const otherOk = checkInvestment({ user: user('pro'), project: large(), amount: 1000, stats: stats(), cercle: { member: false, cercleRaised: 0 } })
  assert.equal(otherOk.ok, true)
})

test('a Circle member uses the Circle limits (25 000 TND per ticket, 150 000 TND in total), not the Basic caps', () => {
  const r = checkInvestment({ user: user('basic'), project: large(), amount: 20000, stats: stats(), cercle: { member: true, cercleRaised: 0 } })
  assert.equal(r.ok, true)
  assert.equal(r.plan, 'cercle')
  const over = checkInvestment({ user: user('basic'), project: large(), amount: 26000, stats: stats(), cercle: { member: true, cercleRaised: 0 } })
  assert.equal(over.code, 'INVEST_MAX_PER_PLAN')
  assert.equal(over.fields.max, CERCLE.memberMaxPerInvest)
})

test('a large project keeps 20 % for other investors: Circle money stops at 80 % of the objective', () => {
  const stats80 = stats()
  // already 75 000 TND from the Circle on a 100 000 TND project
  const r = checkInvestment({ user: user('basic'), project: large(), amount: 10000, stats: stats80, cercle: { member: true, cercleRaised: 75000 } })
  assert.equal(r.code, 'CERCLE_RESERVE')
  assert.equal(r.fields.max, 80000)
  assert.equal(r.fields.pct, 20)
  const ok = checkInvestment({ user: user('basic'), project: large(), amount: 5000, stats: stats80, cercle: { member: true, cercleRaised: 75000 } })
  assert.equal(ok.ok, true)
})

test('after the 48 h early access, other investors put their 1 000 TND ticket in a large project', () => {
  const fresh = large({ publishedAt: daysFromNow(-0.01) }) // just published
  const early = checkInvestment({ user: user('pro'), project: fresh, amount: 1000, stats: stats(), cercle: { member: false, cercleRaised: 0 } })
  assert.equal(early.code, 'CERCLE_EARLY')
  assert.equal(early.fields.hours, 48)
  const old = large({ publishedAt: daysFromNow(-3) })
  assert.equal(checkInvestment({ user: user('pro'), project: old, amount: 1000, stats: stats(), cercle: { member: false, cercleRaised: 0 } }).ok, true)
  // a Circle member may invest during the early access
  assert.equal(checkInvestment({ user: user('basic'), project: fresh, amount: 5000, stats: stats(), cercle: { member: true, cercleRaised: 0 } }).ok, true)
})

test('a small project is not touched by the Circle rules', () => {
  const r = checkInvestment({ user: user('basic'), project: small(), amount: 500, stats: stats(), cercle: { member: false, cercleRaised: 0 } })
  assert.equal(r.ok, true)
})

test('to join the Circle an investor must be verified and have 50 000 TND of confirmed investments in total', () => {
  assert.equal(CERCLE.minTotalInvestedTnd, 50000)
  assert.equal(joinRequirement({ user: user('pro', { isVerified: false }), totalInvested: 60000 }).reason, 'verified')
  const below = joinRequirement({ user: user('pro'), totalInvested: 49999 })
  assert.equal(below.ok, false)
  assert.equal(below.reason, 'total')
  assert.equal(below.min, 50000)
  assert.equal(below.current, 49999)
  assert.equal(joinRequirement({ user: user('pro'), totalInvested: 0 }).reason, 'total')
  // the account age and the number of tickets no longer matter: only the total
  assert.deepEqual(joinRequirement({ user: user('basic', { createdAt: new Date() }), totalInvested: 50000 }), { ok: true })
  assert.deepEqual(joinRequirement({ user: user('basic'), totalInvested: 120000 }), { ok: true })
})
