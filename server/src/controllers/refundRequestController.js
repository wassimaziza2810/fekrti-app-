// Refund demands (owner and investor): a floating form asks why, the server fixes the amount from
// the payments it recorded, and the admin approves, refuses, then pays the refund by bank transfer.
import { ApiError } from '../middlewares/index.js'
import { sequelize, Payment, RefundRequest, User } from '../models/index.js'
import { paidPayments } from '../services/refundRequests.js'
import { receiptNo, saveProof } from '../services/settlements.js'
import { audit, notify } from '../services/record.js'

const money = (n) => Number(n) || 0
const OPEN = ['pending', 'approved']
const ASKER = ['owner', 'investor']

const view = (r) => ({
  id: r.id,
  amount: money(r.amount),
  currency: r.currency || 'TND',
  reason: r.reason,
  status: r.status,
  note: r.decisionNote || null,
  askedAt: r.createdAt,
  decidedAt: r.decidedAt,
  settledAt: r.settledAt || null,
  reference: r.settlementRef || null,
  hasProof: !!r.proofKey,
  paymentId: r.paymentId || null,
  receiptNo: r.paymentId ? receiptNo('REC', r.paymentId, r.settledAt || r.createdAt) : null,
})

const findOpen = (userId) => RefundRequest.findOne({ where: { userId, status: OPEN }, order: [['id', 'DESC']] })

/** GET /refund-requests/summary — the amount already paid (read-only) and the user's own details. */
export async function summary(req, res) {
  const [user, paid, open] = await Promise.all([
    User.findByPk(req.user.id, { attributes: ['id', 'fullName', 'email', 'phone', 'governorate', 'role', 'subscriptionPlan', 'createdAt'] }),
    paidPayments(req.user.id),
    findOpen(req.user.id),
  ])
  res.json({
    amountPaid: paid.total,
    refunded: paid.refunded,
    currency: 'TND',
    payments: paid.payments.length,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone || null,
      governorate: user.governorate || null,
      role: user.role,
      plan: user.subscriptionPlan || null,
    },
    open: open ? view(open) : null,
  })
}

/** POST /refund-requests { reason } — the amount comes from the server, never from the client. */
export async function create(req, res) {
  const reason = String(req.body.reason || '').trim()
  if (await findOpen(req.user.id)) throw new ApiError(409, 'REFUND_ALREADY_ASKED')
  const paid = await paidPayments(req.user.id)
  if (!paid.total) throw new ApiError(409, paid.refunded > 0 ? 'REFUND_NOTHING_LEFT' : 'NOTHING_PAID')

  const row = await sequelize.transaction(async (transaction) => {
    const created = await RefundRequest.create(
      { userId: req.user.id, role: req.user.role, amount: paid.total, reason, paymentIds: paid.payments.map((p) => p.id) },
      { transaction },
    )
    await audit(req.user.id, 'refund.requested', 'refundRequest', created.id, { amount: created.amount }, { transaction })
    const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'], raw: true, transaction })
    for (const admin of admins) {
      await notify(admin.id, 'refundRequested', { meta: { amount: created.amount, requestId: created.id } }, { transaction })
    }
    return created
  })
  res.status(201).json({ request: view(row) })
}

/** GET /refund-requests/mine — the user's own history, newest first. */
export async function mine(req, res) {
  const rows = await RefundRequest.findAll({ where: { userId: req.user.id }, order: [['id', 'DESC']], limit: 50 })
  res.json({ requests: rows.map(view) })
}

/**
 * GET /admin/refund-requests?status= — every demand with who asked, plus each user's money balance:
 * what they paid, what was refunded, what is still asked, and the net balance.
 */
export async function adminList(req, res) {
  const where = req.query.status ? { status: req.query.status } : {}
  const rows = await RefundRequest.findAll({ where, order: [['id', 'DESC']], limit: 200 })
  const all = await RefundRequest.findAll({ attributes: ['userId', 'amount', 'status'], raw: true })
  const userIds = [...new Set([...all.map((r) => r.userId), ...(await Payment.findAll({ attributes: ['userId'], raw: true })).map((p) => p.userId)])]
  const [users, payments] = await Promise.all([
    User.findAll({ where: { id: userIds, role: ASKER }, attributes: ['id', 'fullName', 'email', 'phone', 'governorate', 'role'], raw: true }),
    Payment.findAll({ where: { userId: userIds }, attributes: ['userId', 'purpose', 'amount', 'status'], raw: true }),
  ])
  const paidOf = (id) => payments.filter((p) => p.userId === id && p.status === 'success' && p.purpose !== 'refund').reduce((s, p) => s + money(p.amount), 0)
  const refundedOf = (id) => payments.filter((p) => p.userId === id && p.purpose === 'refund' && ['refunded', 'partially_refunded', 'success'].includes(p.status)).reduce((s, p) => s + money(p.amount), 0)
  const askedOf = (id) => all.filter((r) => r.userId === id && OPEN.includes(r.status)).reduce((s, r) => s + money(r.amount), 0)

  res.json({
    requests: rows.map((r) => {
      const user = users.find((u) => u.id === r.userId)
      return {
        ...view(r),
        user: user ? { id: user.id, name: user.fullName, email: user.email, phone: user.phone || null, governorate: user.governorate || null, role: user.role } : null,
      }
    }),
    balances: users
      .map((user) => {
        const paid = paidOf(user.id)
        const refunded = refundedOf(user.id)
        return {
          user: { id: user.id, name: user.fullName, email: user.email, role: user.role },
          paid,
          refunded,
          asked: askedOf(user.id),
          balance: paid - refunded,
        }
      })
      .filter((row) => row.paid || row.refunded || row.asked)
      .sort((a, b) => b.paid - a.paid),
    totals: {
      pending: all.filter((r) => r.status === 'pending').length,
      pendingAmount: all.filter((r) => r.status === 'pending').reduce((s, r) => s + money(r.amount), 0),
      approved: all.filter((r) => r.status === 'approved').length,
      approvedAmount: all.filter((r) => r.status === 'approved').reduce((s, r) => s + money(r.amount), 0),
      paid: all.filter((r) => r.status === 'paid').length,
      paidAmount: all.filter((r) => r.status === 'paid').reduce((s, r) => s + money(r.amount), 0),
    },
  })
}

/** PATCH /admin/refund-requests/:id { status: approved|rejected, note } — the user is notified. */
export async function decide(req, res) {
  const status = req.body.status
  const note = String(req.body.note || '').trim() || null
  const row = await sequelize.transaction(async (transaction) => {
    const found = await RefundRequest.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!found) throw new ApiError(404, 'NOT_FOUND')
    if (found.status !== 'pending') throw new ApiError(409, 'INVALID_TRANSITION')
    await found.update({ status, decisionNote: note, decidedBy: req.user.id, decidedAt: new Date() }, { transaction })
    await audit(req.user.id, `refund.${status}`, 'refundRequest', found.id, { amount: found.amount, note }, { transaction })
    await notify(found.userId, 'refundDecided', { meta: { amount: found.amount, status, requestId: found.id } }, { transaction })
    return found
  })
  res.json({ ok: true, request: view(row) })
}

/**
 * PATCH /admin/refund-requests/:id/paid { reference } + optional file "proof" — the money was sent.
 * One refund payment row is created, so the user's history, receipts and balance show it.
 */
export async function settle(req, res) {
  const proofKey = await saveProof(req.file)
  const reference = String(req.body.reference || '').trim()
  const note = String(req.body.note || '').trim() || null
  const row = await sequelize.transaction(async (transaction) => {
    const found = await RefundRequest.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!found) throw new ApiError(404, 'NOT_FOUND')
    if (found.status !== 'approved') throw new ApiError(409, 'INVALID_TRANSITION')
    const now = new Date()
    const payment = await Payment.create(
      {
        userId: found.userId, purpose: 'refund', amount: found.amount, currency: 'TND', status: 'refunded',
        provider: 'bank-transfer', settledAt: now, settlementRef: reference, proofKey,
        rawVerify: { refundRequestId: found.id },
      },
      { transaction },
    )
    await found.update(
      { status: 'paid', settledAt: now, settlementRef: reference, proofKey, settledBy: req.user.id, paymentId: payment.id, decisionNote: found.decisionNote || note },
      { transaction },
    )
    await audit(req.user.id, 'refund.paid', 'refundRequest', found.id, { amount: found.amount, reference, proof: !!proofKey, paymentId: payment.id }, { transaction })
    await notify(found.userId, 'refundPaid', { meta: { amount: found.amount, requestId: found.id } }, { transaction })
    return found
  })
  res.json({ ok: true, request: view(row) })
}
