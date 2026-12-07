// Daily jobs, run inside the API process: once at boot, then every 24 h.
// ponytail: setInterval in one process; move to Railway Cron or a worker if the API runs on several instances.
import { Op } from 'sequelize'
import { sequelize, IdentityDocument, Project, Investment, User } from './models/index.js'
import { moveProject } from './services/workflow.js'
import { notify } from './services/record.js'
import { storage } from './services/storage.js'
import { audit } from './services/record.js'
import { anonymizeDeleted } from './controllers/accountController.js'
import { releaseAllFunds } from './services/investmentPayments.js'

/** ID files are deleted after purgeAfter (decision + ID_RETENTION_DAYS); the review result stays. */
export async function purgeIdentityFiles(now = new Date()) {
  const docs = await IdentityDocument.findAll({ where: { purgeAfter: { [Op.lte]: now }, files: { [Op.ne]: null } } })
  for (const doc of docs) {
    for (const key of Object.values(doc.files || {})) await storage.remove('private', key)
    await doc.update({ files: null })
    await audit(null, 'identity.files_purged', 'identity_document', doc.id)
  }
  return docs.length
}

/** Funding window over without the objective (all or nothing) -> unfunded, (+ half the fee back under 30 %). */
export async function markUnfunded(now = new Date()) {
  const due = await Project.findAll({ where: { status: 'approved', fundingDeadline: { [Op.lte]: now } } })
  let n = 0
  for (const p of due) {
    const raised = Number(await Investment.sum('amount', { where: { projectId: p.id, confirmedByOwner: true, confirmedByInvestor: true } })) || 0
    if (raised >= Number(p.amountNeeded || 0)) continue
    await sequelize.transaction((transaction) => moveProject(p, 'unfunded', { transaction }))
    n += 1
  }
  return n
}

/** Paid plans end after their 30 days (no auto-renewal): back to Basic. */
export async function expirePlans(now = new Date()) {
  const users = await User.findAll({ where: { planExpiresAt: { [Op.lte]: now }, subscriptionPlan: ['pro', 'proplus'] } })
  for (const u of users) {
    await u.update({ subscriptionPlan: 'basic', planExpiresAt: null })
    await notify(u.id, 'planExpired')
    await audit(null, 'plan.expired', 'user', u.id)
  }
  return users.length
}

/** Funded projects: first release when the contest window is over, second half after the owner's delay (§8). */
export async function releaseFunds(now = new Date()) {
  return releaseAllFunds(now)
}

const JOBS = [purgeIdentityFiles, releaseFunds, markUnfunded, expirePlans, anonymizeDeleted]

export function startJobs() {
  const run = () => JOBS.forEach((job) => job().catch((err) => console.error(`job ${job.name}:`, err.message)))
  run()
  setInterval(run, 24 * 60 * 60 * 1000).unref()
}
