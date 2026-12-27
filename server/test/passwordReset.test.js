import test from 'node:test'
import assert from 'node:assert/strict'
import { RESET_TTL_MINUTES, hashToken, expiryFrom, resetState, tokenIssuedBefore } from '../src/services/resetRules.js'

test('a reset token is stored only as its SHA-256 hash', () => {
  assert.match(hashToken('abc'), /^[a-f0-9]{64}$/)
  assert.notEqual(hashToken('abc'), 'abc')
  assert.equal(hashToken('abc'), hashToken('abc'))
  assert.notEqual(hashToken('abc'), hashToken('abd'))
})

test('the reset link expires one hour after it is created', () => {
  const now = new Date('2026-12-27T10:00:00Z')
  assert.equal(RESET_TTL_MINUTES, 60)
  assert.equal(expiryFrom(now).toISOString(), '2026-12-27T11:00:00.000Z')
})

test('only an unused reset link before its expiry is valid', () => {
  const now = new Date('2026-12-27T11:00:00.000Z')
  const row = (expiresAt, usedAt = null) => ({ expiresAt: new Date(expiresAt), usedAt: usedAt && new Date(usedAt) })
  assert.equal(resetState(null, now), 'missing')
  assert.equal(resetState(row('2026-12-27T11:00:01.000Z'), now), 'valid')
  assert.equal(resetState(row('2026-12-27T11:00:00.000Z'), now), 'expired') // expires at the limit, not after
  assert.equal(resetState(row('2026-12-27T12:00:00.000Z'), now), 'valid')
  assert.equal(resetState(row('2026-12-27T12:00:00.000Z', '2026-12-27T10:30:00.000Z'), now), 'used') // one use only
  assert.equal(resetState(row('2026-12-27T10:30:00.000Z', '2026-12-27T10:00:00.000Z'), now), 'used') // used wins over expired
})

test('a session opened before the password reset is refused, a newer one still works', () => {
  const changed = new Date('2026-12-27T10:00:00.500Z')
  assert.equal(tokenIssuedBefore(Date.UTC(2026, 11, 27, 9, 59, 59) / 1000, changed), true) // token from before
  assert.equal(tokenIssuedBefore(Date.UTC(2026, 11, 27, 10, 0, 1) / 1000, changed), false) // login after the reset
  assert.equal(tokenIssuedBefore(Date.UTC(2026, 11, 27, 9, 59, 59) / 1000, null), false) // never reset
  assert.equal(tokenIssuedBefore(undefined, changed), false)
})
