// Payout ledger and receipts (roadmap step 3): the admin pays what the revenue share created, keeps the
// bank transfer reference and an optional proof, and the investor reads a receipt it can print.
import { ApiError } from '../middlewares/index.js'
import { sequelize, Payment, Payout, Project, User } from '../models/index.js'
import { receiptNo, saveProof } from '../services/settlements.js'
import { CONTENT_TYPES, storage } from '../services/storage.js'
import { audit, notify } from '../services/record.js'

const money = (n) => Number(n) || 0

/** GET /admin/payouts?status=due|paid|all — the ledger, oldest due first. */
export async function listPayouts(req, res) {
  const status = req.query.status || 'due'
  const where = status === 'all' ? {} : { status }
  const rows = await Payout.findAll({ where, order: status === 'due' ? [['id', 'ASC']] : [['id', 'DESC']], limit: 200 })
  const [users, projects] = await Promise.all([
    User.findAll({ where: { id: rows.map((r) => r.investorId) }, attributes: ['id', 'fullName', 'email'], raw: true }),
    Project.findAll({ where: { id: rows.map((r) => r.projectId) }, attributes: ['id', 'name'], raw: true }),
  ])
  const due = rows.filter((r) => r.status === 'due')
  const paid = rows.filter((r) => r.status === 'paid')
  res.json({
    rows: rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      projectName: projects.find((p) => p.id === r.projectId)?.name || null,
      investorName: users.find((u) => u.id === r.investorId)?.fullName || '—',
      investorEmail: users.find((u) => u.id === r.investorId)?.email || null,
      month: r.month,
      amount: money(r.amount),
      status: r.status,
      paidAt: r.paidAt,
      reference: r.settlementRef || null,
      hasProof: !!r.proofKey,
      receiptNo: r.status === 'paid' ? receiptNo('PAY', r.id, r.paidAt || new Date()) : null,
    })),
    totals: {
      due: due.length,
      dueAmount: due.reduce((s, r) => s + money(r.amount), 0),
      paid: paid.length,
      paidAmount: paid.reduce((s, r) => s + money(r.amount), 0),
    },
  })
}

/** PATCH /admin/payouts/:id/paid { reference } + optional multipart file "proof". One-shot, locked. */
export async function settlePayout(req, res) {
  const proofKey = await saveProof(req.file)
  const reference = String(req.body.reference || '').trim()
  const payout = await sequelize.transaction(async (transaction) => {
    const row = await Payout.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!row) throw new ApiError(404, 'NOT_FOUND')
    if (row.status === 'paid') throw new ApiError(409, 'INVALID_TRANSITION')
    const now = new Date()
    await row.update(
      { status: 'paid', paidAt: now, settlementRef: reference, proofKey: proofKey || row.proofKey, settledBy: req.user.id },
      { transaction },
    )
    await audit(req.user.id, 'payout.paid', 'payout', row.id, { amount: row.amount, month: row.month, reference, proof: !!proofKey }, { transaction })
    await notify(row.investorId, 'payoutPaid', { projectId: row.projectId, meta: { amount: row.amount, month: row.month } }, { transaction })
    return row
  })
  res.json({
    ok: true,
    payout: {
      id: payout.id,
      status: payout.status,
      paidAt: payout.paidAt,
      reference: payout.settlementRef,
      receiptNo: receiptNo('PAY', payout.id, payout.paidAt),
    },
  })
}

/** Receipt data, once for a paid (or due) payout: what the investor prints or saves. */
export async function payoutReceipt(req, res) {
  const row = await Payout.findByPk(req.params.id)
  if (!row || (row.investorId !== req.user.id && req.user.role !== 'admin')) throw new ApiError(404, 'NOT_FOUND')
  const [project, investor] = await Promise.all([
    Project.findByPk(row.projectId, { attributes: ['id', 'name'] }),
    User.findByPk(row.investorId, { attributes: ['id', 'fullName', 'email'] }),
  ])
  res.json({
    receipt: {
      kind: 'payout',
      number: receiptNo('PAY', row.id, row.paidAt || row.createdAt || new Date()),
      status: row.status,
      amount: money(row.amount),
      currency: 'TND',
      month: row.month,
      revenue: money(row.revenue),
      reference: row.settlementRef || null,
      settledAt: row.paidAt,
      issuedAt: row.paidAt || row.createdAt,
      project: project ? { id: project.id, name: project.name } : null,
      party: investor ? { name: investor.fullName, email: investor.email } : null,
    },
  })
}

/** Receipt for a refund (or any payment of the requester): amount, project, transfer reference. */
export async function paymentReceipt(req, res) {
  const row = await Payment.findByPk(req.params.id)
  if (!row || (row.userId !== req.user.id && req.user.role !== 'admin')) throw new ApiError(404, 'NOT_FOUND')
  const [project, user, original] = await Promise.all([
    row.projectId ? Project.findByPk(row.projectId, { attributes: ['id', 'name'] }) : null,
    User.findByPk(row.userId, { attributes: ['id', 'fullName', 'email'] }),
    row.refundOf ? Payment.findByPk(row.refundOf, { attributes: ['id', 'amount', 'purpose'] }) : null,
  ])
  res.json({
    receipt: {
      kind: 'payment',
      purpose: row.purpose,
      number: receiptNo('REC', row.id, row.settledAt || row.createdAt || new Date()),
      status: row.status,
      plan: row.plan || null,
      amount: money(row.amount),
      currency: row.currency || 'TND',
      reference: row.settlementRef || null,
      settledAt: row.settledAt,
      issuedAt: row.settledAt || row.createdAt,
      originalAmount: original ? money(original.amount) : null,
      project: project ? { id: project.id, name: project.name } : null,
      party: user ? { name: user.fullName, email: user.email } : null,
    },
  })
}

/** Private proof file: admin only, audited, never cached. */
async function sendProof(res, admin, { key, subjectType, subjectId, amount }) {
  if (!key) throw new ApiError(404, 'NOT_FOUND')
  let buffer
  try {
    buffer = await storage.read('private', key)
  } catch {
    throw new ApiError(404, 'NOT_FOUND')
  }
  await audit(admin.id, 'proof.viewed', subjectType, subjectId, { amount })
  res.set({
    'Content-Type': CONTENT_TYPES[key.split('.').pop()],
    'Content-Disposition': 'inline',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  })
  res.send(buffer)
}

export async function payoutProof(req, res) {
  const row = await Payout.findByPk(req.params.id)
  if (!row) throw new ApiError(404, 'NOT_FOUND')
  return sendProof(res, req.user, { key: row.proofKey, subjectType: 'payout', subjectId: row.id, amount: row.amount })
}

export async function paymentProof(req, res) {
  const row = await Payment.findByPk(req.params.id)
  if (!row) throw new ApiError(404, 'NOT_FOUND')
  return sendProof(res, req.user, { key: row.proofKey, subjectType: 'payment', subjectId: row.id, amount: row.amount })
}
