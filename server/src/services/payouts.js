// Monthly revenue declaration and the payouts it creates (docs/fekrti-ameliorations2.md §11).
// The owner never sets what it pays: the server computes the split from the declared revenue and the frozen percentage.
import { Op } from 'sequelize'
import { ApiError } from '../middlewares/index.js'
import { sequelize, Project, Investment, Payout, RevenueDeclaration } from '../models/index.js'
import { monthlyPayouts, shareCap, SHARE_DEFAULT_PCT } from './share.js'
import { mismatchReason } from './revenueChecks.js'
import { audit, notify } from './record.js'

export const sharePctOf = (project) => project.revenueSharePct || SHARE_DEFAULT_PCT

/** Tickets that count for a payout: funding counts only when both sides confirmed (like the rest of v3). */
export function fundedTickets(projectId, transaction) {
  return Investment.findAll({
    where: { projectId, confirmedByOwner: true, confirmedByInvestor: true },
    order: [['id', 'ASC']],
    transaction,
    ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  })
}

/**
 * Declare one month of revenue for a project and create the payouts. Locked and one-shot: the unique index on
 * (investmentId, month) is the last guard against a double payment.
 */
export async function declareMonthlyRevenue(project, { month, revenue, doc, declaredBy = null }) {
  if (!doc?.key) throw new ApiError(422, 'DOCUMENT_REQUIRED', { document: 'required' })
  return sequelize.transaction(async (transaction) => {
    project = await Project.findByPk(project.id, { transaction, lock: transaction.LOCK.UPDATE })
    if (project.status !== 'approved') throw new ApiError(409, 'INVALID_TRANSITION')
    if (await Payout.findOne({ where: { projectId: project.id, month }, transaction })) throw new ApiError(409, 'SHARE_ALREADY_DECLARED', { month })
    if (await RevenueDeclaration.findOne({ where: { projectId: project.id, month }, transaction })) throw new ApiError(409, 'SHARE_ALREADY_DECLARED', { month })
    // §5: the declaration keeps its supporting document, and a sharp change flags a mismatch for the admin.
    const previous = await RevenueDeclaration.findOne({ where: { projectId: project.id, month: { [Op.lt]: month } }, order: [['month', 'DESC']], transaction })
    const reason = mismatchReason(previous?.revenue, revenue)
    await RevenueDeclaration.create(
      { projectId: project.id, month, revenue, docKey: doc.key, docName: doc.name || `${month}`, status: reason ? 'flagged' : 'normal', flagReason: reason, declaredBy },
      { transaction },
    )
    const pct = sharePctOf(project)
    const tickets = await fundedTickets(project.id, transaction)
    if (!tickets.length) throw new ApiError(409, 'NO_FUNDED_TICKETS')
    const rows = monthlyPayouts({
      revenueTnd: revenue,
      pct,
      tickets: tickets.map((t) => ({ id: t.id, amount: t.amount, totalReturned: t.totalReturned })),
      month,
    })
    const paid = rows.filter((r) => r.amount > 0)
    const now = new Date()
    for (const row of paid) {
      const ticket = tickets.find((t) => t.id === row.investmentId)
      await Payout.create({ projectId: project.id, investmentId: row.investmentId, investorId: ticket.investorId, month, revenue, amount: row.amount, status: 'due' }, { transaction })
      await Investment.update({ totalReturned: row.returned + row.amount, lastPayoutAt: now }, { where: { id: row.investmentId }, transaction })
      await notify(ticket.investorId, 'payoutDue', { projectId: project.id, meta: { month, amount: row.amount } }, { transaction })
    }
    const completed = rows.every((r) => r.finished)
    if (completed && project.status !== 'completed') await project.update({ status: 'completed', shareCompletedAt: now }, { transaction })
    const carried = rows.filter((r) => r.carried).length
    await audit(project.ownerId, 'share.declared', 'project', project.id, { month, revenue, pct, paid: paid.length, carried, completed, flagged: reason || null }, { transaction })
    return { projectId: project.id, month, pct, revenue, total: paid.reduce((s, r) => s + r.amount, 0), rows, carried, completed, status: reason ? 'flagged' : 'normal', flagReason: reason }
  })
}

/** Terms and per-ticket state, for the owner and the admin. */
export async function shareTerms(project) {
  const [tickets, declarations] = await Promise.all([
    fundedTickets(project.id),
    RevenueDeclaration.findAll({ where: { projectId: project.id }, order: [['month', 'DESC']], raw: true }),
  ])
  const raised = tickets.reduce((s, t) => s + t.amount, 0)
  const pct = sharePctOf(project)
  return {
    projectId: project.id,
    pct,
    frozen: !['draft', 'submitted', 'in_review'].includes(project.status),
    status: project.status,
    raised,
    cap: shareCap(raised),
    completedAt: project.shareCompletedAt,
    declarations: declarations.map((d) => ({ id: d.id, month: d.month, revenue: d.revenue, status: d.status, flagReason: d.flagReason, flagNote: d.flagNote, documentName: d.docName, createdAt: d.createdAt })),
    tickets: tickets.map((t) => ({
      investmentId: t.id,
      investorId: t.investorId,
      amount: t.amount,
      cap: shareCap(t.amount),
      returned: t.totalReturned || 0,
      remaining: Math.max(0, shareCap(t.amount) - (t.totalReturned || 0)),
      lastPayoutAt: t.lastPayoutAt,
    })),
  }
}
