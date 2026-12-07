import test from 'node:test'
import assert from 'node:assert/strict'
import { monthKey, commissionThisMonth, revenueAmount } from '../src/services/dashboard.js'

test('monthKey reads the month in UTC', () => {
  assert.equal(monthKey('2026-12-07T10:00:00Z'), '2026-12')
  assert.equal(monthKey('2026-01-01T00:00:00Z'), '2026-01')
  assert.equal(monthKey(new Date('2026-09-30T23:30:00Z')), '2026-09')
})

test('the month commission keeps only the projects charged inside that month (§9)', () => {
  const projects = [
    { commissionMillimes: 12000, commissionChargedAt: '2026-12-02T09:00:00Z' },
    { commissionMillimes: 8000, commissionChargedAt: '2026-12-31T23:59:00Z' },
    { commissionMillimes: 50000, commissionChargedAt: '2026-11-30T23:59:00Z' },
    { commissionMillimes: 7000, commissionChargedAt: null },
  ]
  assert.equal(commissionThisMonth(projects, '2026-12'), 20000)
})

test('an empty month is 0 and missing values never crash', () => {
  assert.equal(commissionThisMonth([], '2026-12'), 0)
  assert.equal(commissionThisMonth(undefined, '2026-12'), 0)
  assert.equal(commissionThisMonth([{ commissionChargedAt: '2026-12-05T00:00:00Z' }], '2026-12'), 0)
})

test('a 50 % refunded fee leaves half of it as revenue (§5)', () => {
  assert.equal(revenueAmount({ amount: 120000, status: 'success' }), 120000)
  assert.equal(revenueAmount({ amount: 120000, status: 'partially_refunded' }), 60000)
  assert.equal(revenueAmount({ status: 'success' }), 0)
})
