// Money movements of a paid investment (§8): refunds, the two releases approved by the admin, and the commission
// taken once on the first release.
import { ApiError } from '../middlewares/index.js'
import { sequelize, Investment, Payment, Project } from '../models/index.js'
import { commissionOn, firstReleaseReady, secondReleaseReady } from './investmentWindows.js'
import { audit, notify } from './record.js'

/** Simulated refund: a refund row pointing at the original payment, never a real money movement here. */
export async function refundInvestment(investment, { status = 'cancelled', reason = null, transaction } = {}) {
  const patch = { status, confirmedByOwner: false, confirmedByInvestor: false }
  if (status === 'refunded') patch.refundedAt = new Date()
  else patch.retractedAt = new Date()
  await investment.update(patch, { transaction })
  if (investment.paymentId) {
    await Payment.create(
      {
        userId: investment.investorId, purpose: 'investmentRefund', amount: investment.amount, status: 'refunded',
        refundOf: investment.paymentId, projectId: investment.projectId,
      },
      { transaction },
    )
  }
  await audit(investment.investorId, `investment.${status}`, 'investment', investment.id, reason ? { reason } : {}, { transaction })
  return investment
}

/** Collection closed under the objective: every reserved ticket goes back to its investor (§8). */
export async function refundReserved(projectId, { transaction } = {}) {
  const rows = await Investment.findAll({ where: { projectId, status: ['reserved', 'disputed'] }, transaction })
  for (const inv of rows) await refundInvestment(inv, { status: 'refunded', reason: 'unfunded', transaction })
  return rows.length
}

/**
 * Staged release, approved by the admin (one stage per call):
 *  - 'first': every confirmed reserved ticket goes to released_1, once the objective is reached and the contest
 *    window after the last reservation is over. The commission is charged exactly once here.
 *  - 'second': every released_1 ticket goes to released_2, once DELAYS.secondHalfDays have passed since the first
 *    release. A contested ticket stays disputed and is never released.
 */
export async function approveProjectRelease(projectId, stage, { actor = null, now = new Date() } = {}) {
  return sequelize.transaction(async (transaction) => {
    const project = await Project.findByPk(projectId, { transaction, lock: transaction.LOCK.UPDATE })
    if (!project || project.status !== 'approved') throw new ApiError(409, 'INVALID_TRANSITION')
    if (stage === 'first') {
      const reserved = await Investment.findAll({
        where: { projectId: project.id, status: 'reserved', confirmedByOwner: true, confirmedByInvestor: true },
        order: [['id', 'ASC']], transaction,
      })
      if (!reserved.length) throw new ApiError(409, 'RELEASE_NOT_READY')
      const raised = Number(await Investment.sum('amount', {
        where: { projectId: project.id, status: ['reserved', 'released_1', 'released_2'], confirmedByOwner: true, confirmedByInvestor: true },
        transaction,
      })) || 0
      const lastReservedAt = reserved.reduce((m, r) => Math.max(m, new Date(r.updatedAt).getTime()), 0)
      if (!firstReleaseReady({ raised, objective: project.amountNeeded, lastReservedAt: lastReservedAt ? new Date(lastReservedAt) : null }, now)) {
        throw new ApiError(409, 'RELEASE_NOT_READY')
      }
      for (const inv of reserved) await inv.update({ status: 'released_1', firstReleaseAt: now }, { transaction })
      if (!project.commissionChargedAt) {
        const millimes = commissionOn(raised, project.commissionPct)
        await project.update({ commissionChargedAt: now, commissionMillimes: millimes }, { transaction })
        await audit(actor?.id ?? null, 'commission.charged', 'project', project.id, { amount: millimes, raised }, { transaction })
      }
      await audit(actor?.id ?? null, 'release.first', 'project', project.id, { tickets: reserved.length, raised }, { transaction })
      await notify(project.ownerId, 'fundsReleased', { projectId: project.id, meta: { stage: 'first', count: reserved.length } }, { transaction })
      return { stage: 'first', released: reserved.length }
    }
    if (stage === 'second') {
      const rows = await Investment.findAll({ where: { projectId: project.id, status: 'released_1' }, order: [['id', 'ASC']], transaction })
      const firstAt = rows.reduce((m, r) => Math.max(m, r.firstReleaseAt ? new Date(r.firstReleaseAt).getTime() : 0), 0)
      if (!rows.length || !secondReleaseReady({ firstReleaseAt: firstAt ? new Date(firstAt) : null }, now)) {
        throw new ApiError(409, 'RELEASE_NOT_READY')
      }
      for (const inv of rows) await inv.update({ status: 'released_2', secondReleaseAt: now }, { transaction })
      await audit(actor?.id ?? null, 'release.second', 'project', project.id, { tickets: rows.length }, { transaction })
      await notify(project.ownerId, 'fundsReleased', { projectId: project.id, meta: { stage: 'second', count: rows.length } }, { transaction })
      return { stage: 'second', released: rows.length }
    }
    throw new ApiError(422, 'VALIDATION_ERROR', { stage: 'stage' })
  })
}
