import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstReleaseReady, secondReleaseReady, CONTEST_MS } from '../src/services/investmentWindows.js'
import { DELAYS } from '../src/services/pricing.js'

const H = 3600000
const now = new Date('2026-12-26T12:00:00Z').getTime()

test('the first release needs the objective to be reached', () => {
  assert.equal(firstReleaseReady({ raised: 999000, objective: 1000000, lastReservedAt: null }, now), false)
  assert.equal(firstReleaseReady({ raised: 1000000, objective: 1000000, lastReservedAt: null }, now), true)
  assert.equal(firstReleaseReady({ raised: 1000000, objective: 0, lastReservedAt: null }, now), false)
})

test('the first release waits for the contest window after the last reservation', () => {
  const recent = new Date(now - 71 * H)
  const old = new Date(now - 73 * H)
  assert.equal(firstReleaseReady({ raised: 1000000, objective: 1000000, lastReservedAt: recent }, now), false)
  assert.equal(firstReleaseReady({ raised: 1000000, objective: 1000000, lastReservedAt: old }, now), true)
  assert.equal(CONTEST_MS, 72 * H)
})

test('the second release needs a first release at least 30 days ago', () => {
  const day = 86400000
  assert.equal(secondReleaseReady({ firstReleaseAt: null }, now), false)
  assert.equal(secondReleaseReady({ firstReleaseAt: new Date(now - (DELAYS.secondHalfDays - 1) * day) }, now), false)
  assert.equal(secondReleaseReady({ firstReleaseAt: new Date(now - (DELAYS.secondHalfDays + 1) * day) }, now), true)
  assert.equal(DELAYS.secondHalfDays, 30)
})
