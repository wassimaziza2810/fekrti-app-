// Investor limits inside a project (docs/ameliorations.md §1). Pure checks here, the caller loads the numbers.
// Every refusal returns a code the client already translates (errors.<code>).
import { Investment } from '../models/index.js'
import { CERCLE, RESERVE, investorLimits } from './pricing.js'
import { settings } from './settings.js'
import { cercleCap, earlyAccessEndsAt, isEnvergure, minTicketFor } from './cercleRules.js'

const DAY = 86400000

/** Is the 30 % reserve opened? At 80 % of the objective, or from the 81st day of collection (§1). */
export function reserveOpen(project, raisedTnd, now = new Date()) {
  const objective = Number(project?.amountNeeded) || 0
  if (!objective) return true
  if ((Number(raisedTnd) / objective) * 100 >= RESERVE.releaseAtPct) return true
  const startedAt = project?.publishedAt ? new Date(project.publishedAt) : null
  if (!startedAt) return false
  return Math.floor((now - startedAt) / DAY) + 1 >= RESERVE.releaseAtDay
}

/**
 * What one investor already has, and what a project already holds.
 * `myProjects` counts the distinct projects with a ticket, refunded ones included.
 */
export async function investmentStats(investorId, projectId, { transaction } = {}) {
  const mine = await Investment.findAll({ where: { investorId }, attributes: ['projectId', 'amount'], raw: true, transaction })
  const project = await Investment.findAll({ where: { projectId }, attributes: ['investorId', 'amount'], raw: true, transaction })
  const myTotal = mine.reduce((s, r) => s + Number(r.amount || 0), 0)
  const myInProject = mine.filter((r) => r.projectId === projectId).reduce((s, r) => s + Number(r.amount || 0), 0)
  return {
    myTotal,
    myProjects: new Set(mine.map((r) => r.projectId)).size,
    myInProject,
    projectRaised: project.reduce((s, r) => s + Number(r.amount || 0), 0),
    projectFromSmall: project.filter((r) => Number(r.amount) <= RESERVE.smallTicketMax).reduce((s, r) => s + Number(r.amount || 0), 0),
    projectFromLarge: project.filter((r) => Number(r.amount) > RESERVE.smallTicketMax).reduce((s, r) => s + Number(r.amount || 0), 0),
  }
}

/**
 * May this investor put `amount` TND in this project right now?
 * Order matters: the amount rules first, then the project count, then the 40 % cap, then the reserve.
 * Everything is in whole TND.
 */
export function checkInvestment({ user, project, amount, stats, cercle, now = new Date() }) {
  // An active Circle member uses the Circle limits instead of the investor plan limits (Phase 3).
  const member = Boolean(cercle?.member)
  const plan = member
    ? { id: 'cercle', maxPerInvest: CERCLE.memberMaxPerInvest, maxTotal: CERCLE.memberMaxTotal, maxProjects: null }
    : investorLimits(user)
  const value = Number(amount) || 0
  const objective = Number(project?.amountNeeded) || 0
  // §9: the minimum ticket and the 40 % cap are admin settings, read at the moment of the decision.
  const { minInvestTnd: min, maxPerProjectPct } = settings().rules
  const refuse = (code, fields) => ({ ok: false, code, fields })

  if (project?.status !== 'approved') return refuse('NOT_OPEN')
  if (project?.publishedAt === null) return refuse('NOT_OPEN')
  if (value < min) return refuse('INVEST_MIN', { min, amount: value })
  if (plan.maxPerInvest && value > plan.maxPerInvest) return refuse('INVEST_MAX_PER_PLAN', { max: plan.maxPerInvest, plan: plan.id })
  if (plan.maxTotal && stats.myTotal + value > plan.maxTotal) return refuse('INVEST_MAX_TOTAL', { max: plan.maxTotal, used: stats.myTotal, plan: plan.id })

  const isNewProject = stats.myInProject === 0
  if (isNewProject && plan.maxProjects && stats.myProjects >= plan.maxProjects) return refuse('INVEST_MAX_PROJECTS', { max: plan.maxProjects, used: stats.myProjects, plan: plan.id })

  const cap = Math.floor((objective * maxPerProjectPct) / 100)
  if (cap && stats.myInProject + value > cap) return refuse('INVEST_PROJECT_CAP', { pct: maxPerProjectPct, max: cap, used: stats.myInProject })

  const remaining = Math.max(0, objective - stats.projectRaised)
  if (objective && value > remaining) return refuse('INVEST_OVER_REMAINING', { remaining })

  // While the reserve is held, a ticket above 500 DT cannot eat the part kept for small investors.
  if (value > RESERVE.smallTicketMax && !reserveOpen(project, stats.projectRaised, now)) {
    const openPart = Math.floor((objective * (100 - RESERVE.pct)) / 100)
    if (stats.projectFromLarge + value > openPart) return refuse('INVEST_RESERVE', { pct: RESERVE.pct, smallMax: RESERVE.smallTicketMax, openPart })
  }

  // The Circle on large projects (>= 50 000 DT): 5 000 DT minimum for members, 48 h early access for them,
  // 1 000 DT minimum and 20 % of the project kept for other investors (Phase 3).
  if (isEnvergure(project)) {
    const ticketMin = minTicketFor(project, member)
    if (value < ticketMin) return refuse('INVEST_CERCLE_MIN', { min: ticketMin, cercle: member })
    if (!member) {
      const opensAt = earlyAccessEndsAt(project)
      if (opensAt && now < opensAt) return refuse('CERCLE_EARLY', { hours: CERCLE.earlyAccessHours, opensAt: opensAt.toISOString() })
    } else {
      const cap80 = cercleCap(objective)
      const raised = Number(cercle?.cercleRaised) || 0
      if (cap80 && raised + value > cap80) return refuse('CERCLE_RESERVE', { pct: CERCLE.othersSharePct, max: cap80, used: raised })
    }
  }

  return { ok: true, plan: plan.id }
}
