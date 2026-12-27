// Revenue-share endpoints (§11): the owner declares a month with its supporting document, the investor reads what
// it received, the admin checks declarations (flagged mismatches first) and views the private documents.
import { ApiError } from '../middlewares/index.js'
import { Project, Payout, RevenueDeclaration } from '../models/index.js'
import { declareMonthlyRevenue, shareTerms } from '../services/payouts.js'
import { track, audit } from '../services/record.js'
import { sniff, stripMetadata } from '../services/files.js'
import { CONTENT_TYPES, storage } from '../services/storage.js'

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const DOC_TYPES = ['png', 'jpg', 'webp', 'pdf']

const declarationView = (d, projectName = null) => ({
  id: d.id, projectId: d.projectId, projectName, month: d.month, revenue: d.revenue, status: d.status,
  flagReason: d.flagReason, flagNote: d.flagNote, flaggedAt: d.flaggedAt, hasDocument: Boolean(d.docKey),
  documentName: d.docName, createdAt: d.createdAt,
})

const cleanName = (originalName, month, ext) =>
  String(originalName || '').replace(/[^\w.\- ()]/g, '').trim().slice(0, 120) || `declaration-${month}.${ext}`

/** POST /projects/:id/revenue (multipart: month, revenue, document) — the supporting document is required. */
export async function declare(req, res) {
  const { month } = req.body
  if (!MONTH.test(String(month))) throw new ApiError(422, 'VALIDATION_ERROR', { month: 'month' })
  const revenue = Number(req.body.revenue)
  if (!Number.isInteger(revenue) || revenue < 0) throw new ApiError(422, 'VALIDATION_ERROR', { revenue: 'revenue' })
  const project = await Project.findByPk(req.params.id)
  if (!project || project.ownerId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  const file = req.file
  if (!file) throw new ApiError(422, 'DOCUMENT_REQUIRED', { document: 'required' })
  const ext = sniff(file.buffer)
  if (!DOC_TYPES.includes(ext)) throw new ApiError(422, 'VALIDATION_ERROR', { document: 'file' })
  const key = await storage.put('private', stripMetadata(file.buffer, ext), ext)
  let out
  try {
    out = await declareMonthlyRevenue(project, { month, revenue, doc: { key, name: cleanName(file.originalname, month, ext) }, declaredBy: req.user.id })
  } catch (err) {
    await storage.remove('private', key) // no declaration row: never keep an orphan document
    throw err
  }
  track('share_declared', req.user.id, { pct: out.pct, revenue, total: out.total })
  res.status(201).json({
    month: out.month,
    pct: out.pct,
    revenue: out.revenue,
    total: out.total,
    carried: out.carried,
    completed: out.completed,
    status: out.status,
    flagReason: out.flagReason,
    payouts: out.rows
      .filter((r) => r.amount > 0)
      .map(({ investmentId, amount, cap, remaining, finished }) => ({ investmentId, amount, cap, remaining, finished })),
  })
}

/** GET /projects/:id/share — terms, declarations and what each ticket still has to receive (owner or admin). */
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

/** GET /admin/revenue-declarations — mismatches first (flagged), then newest. */
export async function adminList(_req, res) {
  const rows = await RevenueDeclaration.findAll({ order: [['month', 'DESC'], ['id', 'DESC']], limit: 200, raw: true })
  const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId) }, attributes: ['id', 'name'], raw: true })
  const nameOf = Object.fromEntries(projects.map((p) => [p.id, p.name]))
  const list = rows.map((d) => declarationView(d, nameOf[d.projectId] || d.projectId))
  list.sort((a, b) => Number(b.status === 'flagged') - Number(a.status === 'flagged'))
  res.json({ declarations: list, flagged: list.filter((d) => d.status === 'flagged').length })
}

/** PATCH /admin/revenue-declarations/:id { status: 'flagged' | 'cleared', note? } — the admin marks a mismatch. */
export async function adminFlag(req, res) {
  const row = await RevenueDeclaration.findByPk(req.params.id)
  if (!row) throw new ApiError(404, 'NOT_FOUND')
  const { status } = req.body
  if (!['flagged', 'cleared'].includes(status)) throw new ApiError(422, 'VALIDATION_ERROR', { status: 'status' })
  const note = String(req.body.note || '').trim().slice(0, 500) || null
  await row.update({
    status,
    flagNote: note,
    flaggedBy: req.user.id,
    flaggedAt: new Date(),
    flagReason: status === 'flagged' ? (row.flagReason === 'large_change' ? 'large_change' : 'manual') : row.flagReason,
  })
  await audit(req.user.id, `revenue_declaration.${status}`, 'revenue_declaration', row.id, { note, projectId: row.projectId, month: row.month })
  res.json({ declaration: declarationView(row) })
}

/** GET /admin/revenue-declarations/:id/document — private supporting document, admin only, audited. */
export async function adminDocument(req, res) {
  const row = await RevenueDeclaration.findByPk(req.params.id)
  if (!row?.docKey) throw new ApiError(404, 'NOT_FOUND')
  let buffer
  try {
    buffer = await storage.read('private', row.docKey)
  } catch {
    throw new ApiError(404, 'NOT_FOUND')
  }
  await audit(req.user.id, 'revenue_declaration.document_viewed', 'revenue_declaration', row.id, { projectId: row.projectId, month: row.month })
  res.set({
    'Content-Type': CONTENT_TYPES[row.docKey.split('.').pop()],
    'Content-Disposition': 'inline',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  })
  res.send(buffer)
}
