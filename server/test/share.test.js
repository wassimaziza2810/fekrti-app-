import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SHARE_CAP_MULTIPLIER,
  SHARE_MAX_MONTHS,
  SHARE_MIN_PAYOUT_TND,
  isValidSharePct,
  monthlyPayouts,
  monthlyShare,
  shareCap,
  shareProjection,
  splitShares,
} from '../src/services/share.js'

test('the cap is 1,4× what the ticket put in', () => {
  assert.equal(SHARE_CAP_MULTIPLIER, 1.4)
  assert.equal(shareCap(500), 700)
  assert.equal(shareCap(8000), 11200)
  assert.equal(shareCap(6400), 8960)
})

test('the monthly share is the declared revenue times the frozen percentage', () => {
  assert.equal(monthlyShare(4200, 8), 336) // Argile & Mer
  assert.equal(monthlyShare(12000, 7), 840) // OliveTrack
  assert.equal(monthlyShare(9000, 7), 630) // Ferme Zitoun
  assert.equal(monthlyShare(25000, 10), 2500) // SolarPump
  assert.equal(monthlyShare(0, 8), 0)
})

test('a percentage is valid only between 6 and 12 whole points', () => {
  assert.equal(isValidSharePct(6), true)
  assert.equal(isValidSharePct(12), true)
  assert.equal(isValidSharePct(8.5), false)
  assert.equal(isValidSharePct(5), false)
  assert.equal(isValidSharePct(13), false)
  assert.equal(isValidSharePct('8'), true)
})

test('the projection must reach the cap before month 48', () => {
  const ok = shareProjection({ raisedTnd: 8000, pct: 8, monthlyRevenueTnd: 4200 })
  assert.deepEqual(ok, { ok: true, cap: 11200, monthly: 336, months: Math.ceil(11200 / 336), reason: null })
  assert.equal(ok.months, 34)
  const slow = shareProjection({ raisedTnd: 8000, pct: 6, monthlyRevenueTnd: 100 })
  assert.equal(slow.ok, false)
  assert.equal(slow.reason, 'insufficient-projection')
  assert.equal(slow.months > SHARE_MAX_MONTHS, true)
  assert.equal(shareProjection({ raisedTnd: 8000, pct: 8, monthlyRevenueTnd: 0 }).ok, false)
})

test('the split is pro rata and always adds up to the exact total', () => {
  const tickets = [{ amount: 500 }, { amount: 2500 }, { amount: 5000 }]
  const parts = splitShares(336, tickets)
  assert.equal(parts.reduce((s, n) => s + n, 0), 336)
  assert.equal(parts[0], 21) // Sarra: 500 / 8000 × 336
  assert.deepEqual(splitShares(0, tickets), [0, 0, 0])
  assert.deepEqual(splitShares(336, []), [])
  assert.deepEqual(splitShares(1000, [{ amount: 0 }]), [0])
})

test('a ticket stops at its cap and only gets the remainder on its last month', () => {
  const [row] = monthlyPayouts({ revenueTnd: 4200, pct: 8, tickets: [{ id: 1, amount: 8000, totalReturned: 11088 }], month: '2027-03' })
  assert.equal(row.amount, 112) // 11 200 − 11 088, not a full 336
  assert.equal(row.finished, true)
  assert.equal(row.remaining, 0)
})

test('a share under 20 DT is carried to the next month, unless it closes the ticket', () => {
  const small = monthlyPayouts({ revenueTnd: 100, pct: 6, tickets: [{ id: 1, amount: 1000, totalReturned: 0 }], month: '2027-01' })[0]
  assert.equal(small.gross, 6)
  assert.equal(small.amount, 0)
  assert.equal(small.carried, true)
  const final = monthlyPayouts({ revenueTnd: 100, pct: 6, tickets: [{ id: 1, amount: 10, totalReturned: 8 }], month: '2027-01' })[0]
  assert.equal(final.gross >= SHARE_MIN_PAYOUT_TND, false)
  assert.equal(final.amount, 6) // remaining 14 − 8, paid because it closes the ticket
  assert.equal(final.finished, true)
})

test('34 monthly declarations of 336 close Argile & Mer at exactly 11 200', () => {
  let returned = 0
  let months = 0
  let row
  do {
    ;[row] = monthlyPayouts({ revenueTnd: 4200, pct: 8, tickets: [{ id: 1, amount: 8000, totalReturned: returned }], month: `m${months}` })
    returned += row.amount
    months += 1
  } while (!row.finished && months < 60)
  assert.equal(months, 34)
  assert.equal(returned, 11200)
  const after = monthlyPayouts({ revenueTnd: 4200, pct: 8, tickets: [{ id: 1, amount: 8000, totalReturned: returned }], month: 'm34' })[0]
  assert.equal(after.amount, 0) // nothing more is owed once the cap is reached
  assert.equal(after.finished, true)
})
