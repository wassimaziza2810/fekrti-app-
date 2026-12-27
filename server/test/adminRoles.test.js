import test from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN_ROLES, canAdmin } from '../src/services/adminRoles.js'

test('there are two admin roles: principal and verifier', () => {
  assert.deepEqual(ADMIN_ROLES, ['principal', 'verifier'])
})

test('the verifier checks identities, projects, proofs and reports, and nothing about money or accounts', () => {
  for (const action of ['verify', 'readUsers', 'dashboard']) assert.equal(canAdmin('verifier', action), true, action)
  for (const action of ['money', 'settings', 'insights', 'users']) assert.equal(canAdmin('verifier', action), false, action)
})

test('the principal runs the platform and can also verify', () => {
  for (const action of ['verify', 'readUsers', 'dashboard', 'money', 'settings', 'insights', 'users']) assert.equal(canAdmin('principal', action), true, action)
})

test('an admin without a role (old rows) is principal, and an unknown action is refused', () => {
  assert.equal(canAdmin(null, 'settings'), true)
  assert.equal(canAdmin(undefined, 'money'), true)
  assert.equal(canAdmin('principal', 'unknown-action'), false)
  assert.equal(canAdmin('verifier', 'unknown-action'), false)
})
