// Self-check for the money rules that are hard to reach by hand: `npm run selfcheck` (uses the local DB, leaves it as it was
// except one test payment row per run). Checks: fee maths, demo cards, unfunded job + 50% refund_due.
import 'dotenv/config'
import assert from 'node:assert/strict'
import { projectFee } from './services/pricing.js'
import { charge } from './services/cardService.js'
import { sequelize, Project, Payment, Investment } from './models/index.js'
import { markUnfunded } from './jobs.js'

// Fixed launch fee by objective tier (§6): 50 / 80 / 120 DT, identical for every plan.
assert.equal(projectFee(8000).feeMillimes, 50000)
assert.equal(projectFee(10000).feeMillimes, 50000)
assert.equal(projectFee(30000).feeMillimes, 80000)
assert.equal(projectFee(50000).feeMillimes, 80000)
assert.equal(projectFee(120000).feeMillimes, 120000)

// Demo cards: test numbers only, real-looking numbers refused, nothing but brand + last 4 kept.
const good = { number: '4242 4242 4242 4242', expiry: '12/35', cvc: '123', name: 'Test' }
assert.deepEqual(charge(good), { ok: true, state: 'success', card: { brand: 'visa', last4: '4242' } })
assert.equal(charge({ ...good, number: '4000000000000002' }).state, 'failed')
assert.equal(charge({ ...good, number: '4111111111111111' }).fields.number, 'cardNotTest')
assert.equal(charge({ ...good, expiry: '01/20' }).fields.expiry, 'cardExpired')

// Unfunded job: an approved project past its deadline with no confirmed investment -> unfunded + refund_due (50%).
let p = null
for (const candidate of await Project.findAll({ where: { status: 'approved' } })) {
  if (!(await Investment.count({ where: { projectId: candidate.id, confirmedByOwner: true, confirmedByInvestor: true } }))) {
    p = candidate
    break
  }
}
if (p) {
  const fee = await Payment.create({ userId: p.ownerId, purpose: 'projectFee', amount: 40000, status: 'success', projectId: p.id, providerPaymentId: `selfcheck_${Date.now()}` })
  await p.update({ fundingDeadline: new Date(Date.now() - 86400000) })
  await markUnfunded()
  await p.reload()
  assert.equal(p.status, 'unfunded')
  const refund = await Payment.findOne({ where: { refundOf: fee.id } })
  assert.equal(refund.status, 'refund_due')
  assert.equal(refund.amount, 20000)
  console.log(`unfunded job ok on ${p.id} (re-run the seed to restore it)`)
} else console.log("skipped unfunded check: every approved project is funded")
console.log('selfcheck ok')
await sequelize.close()
