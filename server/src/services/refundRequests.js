// What a user can still get back: successful payments minus the refunds already paid out.
// Refund rows are never counted as paid, so asking again can never double the total.
import { Payment } from '../models/index.js'

const PAID_PURPOSES = ['plan', 'projectFee', 'verification', 'investment']
const REFUNDED_STATUSES = ['refunded', 'partially_refunded', 'success']
const amount = (row) => Number(row.amount) || 0

/** Successful payments of one user (oldest first), what was already refunded, and the net refundable total. */
export async function paidPayments(userId) {
  const rows = await Payment.findAll({
    where: { userId },
    attributes: ['id', 'purpose', 'amount', 'status', 'projectId', 'plan', 'createdAt'],
    order: [['id', 'ASC']],
    raw: true,
  })
  const paidRows = rows.filter((row) => row.status === 'success' && PAID_PURPOSES.includes(row.purpose))
  const paid = paidRows.reduce((sum, row) => sum + amount(row), 0)
  const refunded = rows
    .filter((row) => row.purpose === 'refund' && REFUNDED_STATUSES.includes(row.status))
    .reduce((sum, row) => sum + amount(row), 0)
  return {
    paid,
    refunded,
    total: Math.max(paid - refunded, 0),
    payments: paidRows.map((row) => ({
      id: row.id,
      purpose: row.purpose,
      amount: amount(row),
      projectId: row.projectId || null,
      plan: row.plan || null,
      paidAt: row.createdAt,
    })),
  }
}
