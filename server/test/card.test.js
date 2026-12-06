import test from 'node:test'
import assert from 'node:assert/strict'
import { charge } from '../src/services/cardService.js'

const now = new Date('2026-06-01T12:00:00Z')
const good = { number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123', name: 'Demo User' }

test('the two success cards are accepted and keep only brand + last 4', () => {
  const res = charge(good, now)
  assert.equal(res.ok, true)
  assert.equal(res.state, 'success')
  assert.deepEqual(res.card, { brand: 'visa', last4: '4242' })

  const mc = charge({ ...good, number: '5555 5555 5555 4444' }, now)
  assert.equal(mc.ok, true)
  assert.deepEqual(mc.card, { brand: 'mastercard', last4: '4444' })
})

test('the decline test card is a valid card that fails', () => {
  const res = charge({ ...good, number: '4000 0000 0000 0002' }, now)
  assert.equal(res.ok, true)
  assert.equal(res.state, 'failed')
})

test('real-looking numbers are refused', () => {
  const res = charge({ ...good, number: '4111 1111 1111 1111' }, now)
  assert.equal(res.ok, false)
  assert.equal(res.fields.number, 'cardNotTest')
})

test('luhn and length are checked before the test-card list', () => {
  const res = charge({ ...good, number: '4242 4242 4242 4241' }, now)
  assert.equal(res.fields.number, 'cardNumber')
})

test('expired and malformed expiry dates are refused', () => {
  assert.equal(charge({ ...good, expiry: '01/24' }, now).fields.expiry, 'cardExpired')
  assert.equal(charge({ ...good, expiry: '13/30' }, now).fields.expiry, 'cardExpiry')
  assert.equal(charge({ ...good, expiry: '12-30' }, now).fields.expiry, 'cardExpiry')
})

test('cvc and cardholder name are validated', () => {
  assert.equal(charge({ ...good, cvc: '12' }, now).fields.cvc, 'cardCvc')
  assert.equal(charge({ ...good, name: ' ' }, now).fields.name, 'required')
})

test('every field is reported at once', () => {
  const res = charge({ number: '1', expiry: '', cvc: '', name: '' }, now)
  assert.equal(res.ok, false)
  assert.deepEqual(Object.keys(res.fields).sort(), ['cvc', 'expiry', 'name', 'number'])
})
