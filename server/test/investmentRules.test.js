import test from 'node:test'
import assert from 'node:assert/strict'
import { checkInvestment, reserveOpen } from '../src/services/investmentRules.js'

const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000)
const project = (over = {}) => ({ id: 'p1', status: 'approved', publishedAt: new Date(), amountNeeded: 30000, ...over })
const user = (plan = 'basic') => ({ subscriptionPlan: plan, planExpiresAt: plan === 'basic' ? null : daysFromNow(10) })
const stats = (over = {}) => ({ myTotal: 0, myProjects: 1, myInProject: 0, projectRaised: 0, projectFromSmall: 0, projectFromLarge: 0, ...over })

test('every investor may start at 100 DT, never below', () => {
  assert.equal(checkInvestment({ user: user(), project: project(), amount: 100, stats: stats() }).ok, true)
  assert.equal(checkInvestment({ user: user(), project: project(), amount: 99, stats: stats() }).code, 'INVEST_MIN')
})

test('the Découverte plan is capped at 500 DT per investment', () => {
  assert.equal(checkInvestment({ user: user('basic'), project: project(), amount: 501, stats: stats() }).code, 'INVEST_MAX_PER_PLAN')
  assert.equal(checkInvestment({ user: user('basic'), project: project(), amount: 500, stats: stats() }).ok, true)
})

test('the total invested cap applies to the sum of every ticket', () => {
  const r = checkInvestment({ user: user('pro'), project: project(), amount: 200, stats: stats({ myTotal: 7900 }) })
  assert.equal(r.code, 'INVEST_MAX_TOTAL')
  assert.equal(r.fields.max, 8000)
  assert.equal(checkInvestment({ user: user('pro'), project: project(), amount: 100, stats: stats({ myTotal: 7900 }) }).ok, true)
})

test('a new project needs a free slot (3 / 10 / unlimited)', () => {
  assert.equal(checkInvestment({ user: user('basic'), project: project(), amount: 100, stats: stats({ myProjects: 3 }) }).code, 'INVEST_MAX_PROJECTS')
  assert.equal(checkInvestment({ user: user('basic'), project: project(), amount: 100, stats: stats({ myProjects: 3, myInProject: 200 }) }).ok, true)
  assert.equal(checkInvestment({ user: user('proplus'), project: project(), amount: 100, stats: stats({ myProjects: 40 }) }).ok, true)
})

test('one investor may never hold more than 40 % of a project', () => {
  const r = checkInvestment({ user: user('proplus'), project: project(), amount: 3000, stats: stats({ myInProject: 9500 }) })
  assert.equal(r.code, 'INVEST_PROJECT_CAP')
  assert.equal(r.fields.max, 12000)
})

test('the 30 % reserve protects tickets of 500 DT or less until 80 % or day 81', () => {
  const fresh = project({ publishedAt: new Date() })
  assert.equal(reserveOpen(fresh, 12000), false)
  assert.equal(reserveOpen(fresh, 24000), true) // 80 %
  assert.equal(reserveOpen(project({ publishedAt: daysFromNow(-81) }), 0), true) // day 81
  // 30 000 objective: large tickets may only fill 70 % (21 000) while the reserve is held
  const r = checkInvestment({ user: user('proplus'), project: fresh, amount: 2000, stats: stats({ projectRaised: 20000, projectFromLarge: 20000 }) })
  assert.equal(r.code, 'INVEST_RESERVE')
  assert.equal(checkInvestment({ user: user('proplus'), project: fresh, amount: 500, stats: stats({ projectRaised: 20000, projectFromLarge: 20000 }) }).ok, true)
})

test('a ticket cannot go over the remaining amount to fund', () => {
  const r = checkInvestment({ user: user('pro'), project: project(), amount: 2000, stats: stats({ projectRaised: 29500 }) })
  assert.equal(r.code, 'INVEST_OVER_REMAINING')
})
