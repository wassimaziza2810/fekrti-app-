import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canRetract, canDispute, commissionOn, RETRACTION_MS, CONTEST_MS } from '../src/services/investmentWindows.js'

const H = 3600000
const now = new Date('2026-12-06T12:00:00Z').getTime()

test('a reserved investment can be retracted during 48 h only', () => {
  const paid = new Date(now - 47 * H).toISOString()
  assert.equal(canRetract({ status: 'reserved', createdAt: paid }, now), true)
  assert.equal(canRetract({ status: 'reserved', createdAt: new Date(now - 49 * H).toISOString() }, now), false)
  assert.equal(RETRACTION_MS, 48 * H)
})

test('a released investment or an open dispute closes the retraction', () => {
  assert.equal(canRetract({ status: 'released_1', createdAt: new Date(now - H).toISOString() }, now), false)
  assert.equal(canRetract({ status: 'reserved', createdAt: new Date(now - H).toISOString(), disputeOpenedAt: new Date(now) }, now), false)
})

test('the contest window is 72 h after the first release', () => {
  assert.equal(canDispute({ status: 'released_1', firstReleaseAt: new Date(now - 71 * H).toISOString() }, now), true)
  assert.equal(canDispute({ status: 'released_1', firstReleaseAt: new Date(now - 73 * H).toISOString() }, now), false)
  assert.equal(canDispute({ status: 'reserved', firstReleaseAt: new Date(now).toISOString() }, now), false)
  assert.equal(canDispute({ status: 'released_2', firstReleaseAt: new Date(now - H).toISOString() }, now), false)
  assert.equal(CONTEST_MS, 72 * H)
})

test('the commission is taken once on the raised amount at the frozen percentage', () => {
  assert.equal(commissionOn(1000000, 3), 30000)
  assert.equal(commissionOn(5000000, 2), 100000)
  assert.equal(commissionOn(1000000, null), 0)
})
