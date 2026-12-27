import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mismatchReason, CHANGE_FLAG_PCT } from '../src/services/revenueChecks.js'

test('a first declaration is never flagged', () => {
  assert.equal(mismatchReason(null, 5000), null)
  assert.equal(mismatchReason(undefined, 5000), null)
  assert.equal(CHANGE_FLAG_PCT, 50)
})

test('a change below 50 % is normal', () => {
  assert.equal(mismatchReason(5000, 7400), null)
  assert.equal(mismatchReason(5000, 2600), null)
})

test('a rise or a drop of 50 % or more flags a large change', () => {
  assert.equal(mismatchReason(5000, 12000), 'large_change')
  assert.equal(mismatchReason(5000, 7500), 'large_change')
  assert.equal(mismatchReason(5000, 2500), 'large_change')
  assert.equal(mismatchReason(5000, 0), 'large_change')
})

test('a previous month at zero is not a base for a percentage', () => {
  assert.equal(mismatchReason(0, 9000), null)
})
