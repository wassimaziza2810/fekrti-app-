// Half of the fixed launch fee comes back when the collection closes under 30 % of the objective
// (docs/ameliorations.md §5). We record a `refund_due` payment row (the demo provider moves no money);
// the admin pays it back and marks it refunded.
import { Payment, Investment } from '../models/index.js'
import { audit, notify } from './record.js'

export async function createRefundDue(project, reason, { transaction } = {}) {
  const fee = await Payment.findOne({ where: { projectId: project.id, purpose: 'projectFee', status: 'success' }, transaction })
  if (!fee) return null
  const existing = await Payment.findOne({ where: { refundOf: fee.id }, transaction })
  if (existing) return existing
  const refund = await Payment.create({ userId: fee.userId, purpose: 'refund', amount: Math.round(fee.amount / 2), currency: fee.currency, provider: fee.provider, status: 'refund_due', projectId: project.id, refundOf: fee.id, rawVerify: { reason } }, { transaction })
  await audit(null, 'refund.due', 'project', project.id, { paymentId: fee.id, refundId: refund.id, amount: refund.amount, reason }, { transaction })
  await notify(project.ownerId, 'refundDue', { projectId: project.id, meta: { amount: refund.amount } }, { transaction })
  return refund
}

/** Funds raised so far, as the rest of v3 counts them: both sides confirmed. */
export async function raisedFor(projectId, { transaction } = {}) {
  const sum = await Investment.sum('amount', { where: { projectId, confirmedByOwner: true, confirmedByInvestor: true }, transaction })
  return Number(sum) || 0
}

/**
 * The safety net of §5: a collection that ends under 30 % of its objective returns half the fixed fee.
 * Above that threshold the project keeps the fee, whatever the outcome.
 */
export async function refundFeeIfUnder30(project, { transaction } = {}) {
  const objective = Number(project?.amountNeeded) || 0
  if (!objective) return null
  const raised = await raisedFor(project.id, { transaction })
  if (raised >= objective * 0.3) return null
  return createRefundDue(project, 'under30', { transaction })
}
