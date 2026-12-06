// Revenue-share endpoints (§11): the owner declares a month, the investor reads what it received.
import { ApiError } from '../middlewares/index.js'
import { Project, Payout } from '../models/index.js'
import { declareMonthlyRevenue, shareTerms } from '../services/payouts.js'
import { track } from '../services/record.js'

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** POST /projects/:id/revenue { month: 'YYYY-MM', revenue: TND } */
export async function declare(req, res) {
  const { month } = req.body
  if (!MONTH.test(String(month))) throw new ApiError(422, 'VALIDATION_ERROR', { month: 'month' })
  const revenue = Number(req.body.revenue)
  if (!Number.isInteger(revenue) || revenue < 0) throw new ApiError(422, 'VALIDATION_ERROR', { revenue: 'revenue' })
  const project = await Project.findByPk(req.params.id)
  if (!project || project.ownerId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  const out = await declareMonthlyRevenue(project, { month, revenue })
  track('share_declared', req.user.id, { pct: out.pct, revenue, total: out.total })
  res.status(201).json({
    month: out.month,
    pct: out.pct,
    revenue: out.revenue,
    total: out.total,
    carried: out.carried,
    completed: out.completed,
    payouts: out.rows
      .filter((r) => r.amount > 0)
      .map(({ investmentId, amount, cap, remaining, finished }) => ({ investmentId, amount, cap, remaining, finished })),
  })
}

/** GET /projects/:id/share — terms and what each ticket still has to receive (owner or admin). */
export async function show(req, res) {
  const project = await Project.findByPk(req.params.id)
  if (!project || (project.ownerId !== req.user.id && req.user.role !== 'admin')) throw new ApiError(404, 'NOT_FOUND')
  res.json(await shareTerms(project))
}

/** GET /investors/me/payouts — what the investor has received, newest first. */
export async function mine(req, res) {
  const rows = await Payout.findAll({ where: { investorId: req.user.id }, order: [['id', 'DESC']], limit: 200 })
  const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId) }, attributes: ['id', 'name'], raw: true })
  res.json({
    payouts: rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      projectName: projects.find((p) => p.id === r.projectId)?.name || null,
      month: r.month,
      amount: r.amount,
      status: r.status,
      paidAt: r.paidAt,
    })),
    total: rows.reduce((s, r) => s + r.amount, 0),
  })
}
