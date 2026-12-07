// Money movements of a paid investment (§8): refunds, the two releases, and the commission taken on the first one.
import { Op } from 'sequelize'
import { Investment, Payment, Project } from '../models/index.js'
import { DELAYS } from './pricing.js'
import { commissionOn } from './investmentWindows.js'
import { audit } from './record.js'

const DAY = 86400000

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
 * First release when the objective is reached and the 72 h contest window is over, then the second half after
 * DELAYS.secondHalfDays. The commission is charged exactly once, on the first release.
 */
export async function releaseProjectFunds(project, now = new Date()) {
  const funded = ['reserved', 'released_1', 'released_2']
  const raised = Number(await Investment.sum('amount', { where: { projectId: project.id, status: funded, confirmedByOwner: true, confirmedByInvestor: true } })) || 0
  if (!raised || raised < Number(project.amountNeeded || 0)) return 0

  let released = 0
  const last = await Investment.max('updatedAt', { where: { projectId: project.id, status: 'reserved' } })
  const quiet = !last || now - new Date(last).getTime() >= DELAYS.contestHours * 3600000
  if (quiet) {
    const rows = await Investment.findAll({ where: { projectId: project.id, status: 'reserved', confirmedByOwner: true, confirmedByInvestor: true } })
    for (const inv of rows) {
      await inv.update({ status: 'released_1', firstReleaseAt: now })
      released += 1
    }
    if (released && !project.commissionChargedAt) {
      await project.update({ commissionChargedAt: now, commissionMillimes: commissionOn(raised, project.commissionPct) })
      await audit(null, 'commission.charged', 'project', project.id, { amount: commissionOn(raised, project.commissionPct), raised })
    }
  }

  const old = await Investment.findAll({ where: { projectId: project.id, status: 'released_1', firstReleaseAt: { [Op.lte]: new Date(now.getTime() - DELAYS.secondHalfDays * DAY) } } })
  for (const inv of old) {
    await inv.update({ status: 'released_2', secondReleaseAt: now })
    released += 1
  }
  return released
}

/** Daily sweep over funded projects (jobs.js). */
export async function releaseAllFunds(now = new Date()) {
  const projects = await Project.findAll({ where: { status: 'approved' } })
  let n = 0
  for (const p of projects) n += await releaseProjectFunds(p, now)
  return n
}
