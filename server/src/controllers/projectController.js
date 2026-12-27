import { ApiError } from '../middlewares/index.js'
import { Project, Like, Report, Rating, Investment, InvestorProfile, User, IdentityDocument, ProjectIdentity, ProjectProof } from '../models/index.js'
import { loadProjects, PUBLIC_PROJECT, ratingStats, projectsById } from '../services/views.js'
import { notify, audit, track } from '../services/record.js'
import { storage } from '../services/storage.js'
import { imageFromDataUrl } from '../services/files.js'
import { companyFor } from './verificationController.js'
import { sequelize, Company, Verification } from '../models/index.js'
import { moveProject, PROJECT_FIELDS } from '../services/workflow.js'
import { ownerPlan } from '../services/pricing.js'
import { SHARE_DEFAULT_PCT, isValidSharePct } from '../services/share.js'
import { MAX_PROOFS, PROOF_KINDS, proofView, removeProjectProofFile, saveProjectProofFile } from '../services/proofs.js'

/** Logo data URL from the Launch pad -> public file key (null when absent). */
async function saveLogo(dataUrl) {
  if (!dataUrl) return null
  const img = imageFromDataUrl(dataUrl)
  if (!img) throw new ApiError(422, 'VALIDATION_ERROR', { logoDataUrl: 'logo' })
  return storage.put('public', img.buffer, img.ext)
}

const text = (v) => (typeof v === 'string' ? { fr: v, en: v, ar: v } : v)
const TEXT_FIELDS = ['tagline', 'pitch', 'problem', 'solution', 'useOfFunds']

async function ownedProject(req) {
  const p = await Project.findByPk(req.params.id)
  if (!p) throw new ApiError(404, 'NOT_FOUND')
  if (p.ownerId !== req.user.id) throw new ApiError(403, 'FORBIDDEN')
  return p
}

export const list = async (req, res) => res.json({ projects: await loadProjects(req.user) })

export async function get(req, res) {
  const [project] = await loadProjects(req.user, { id: req.params.id })
  if (!project) throw new ApiError(404, 'NOT_FOUND')
  res.json({ project })
}

/** Platform counters on the public pages. */
export async function stats(_req, res) {
  const [launched, raised, activeInvestors] = await Promise.all([
    Project.count({ where: PUBLIC_PROJECT, include: [{ model: User, as: 'owner', attributes: [] }] }),
    Investment.sum('amount', { where: { confirmedByOwner: true, confirmedByInvestor: true } }),
    InvestorProfile.count({ where: { isActive: true } }),
  ])
  res.json({ launched, raised: raised || 0, activeInvestors })
}

/** Launch pad submit: company (RNE) + project. ID files are never part of this payload (see POST /me/identity). */
export async function launch(req, res) {
  const d = req.body
  const me = req.user
  if (d.revenueSharePct !== undefined && !isValidSharePct(d.revenueSharePct)) throw new ApiError(422, 'VALIDATION_ERROR', { revenueSharePct: 'sharePct' })
  const company = await companyFor(me, { ...d.company, rne: d.rne ?? d.company?.rne, governorate: d.company?.governorate || d.governorate })
  const logoKey = await saveLogo(d.logoDataUrl)
  const project = await Project.create({
    id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    ownerId: me.id,
    name: d.name,
    tagline: text(d.tagline || d.pitch.slice(0, 60)),
    pitch: text(d.pitch), problem: text(d.problem), solution: text(d.solution), useOfFunds: text(d.useOfFunds),
    sector: d.sector, governorate: d.governorate, stage: d.stage, amountNeeded: Number(d.amountNeeded), rne: company.rne, companyId: company.id,
    status: 'draft',
    team: [{ name: me.fullName, role: text('Fondateur·rice') }, ...(d.team || []).filter((m) => m?.name).map((m) => ({ name: String(m.name).slice(0, 120), role: text(String(m.role || '').slice(0, 80)) }))],
    logo: { shape: 'spark', tone: 'terracotta' },
    logoKey,
    revenueSharePct: d.revenueSharePct === undefined ? SHARE_DEFAULT_PCT : Number(d.revenueSharePct), // frozen at approval (§11)
    documents: [{ name: 'Business plan.pdf', size: '—' }],
  })
  // Stays a draft until the project fee is paid (POST /api/payments, purpose projectFee, demo card checkout).
  await audit(me.id, 'project.draft', 'project', project.id)
  const [view] = await loadProjects(me, { id: project.id })
  res.status(201).json({ project: view })
}

/**
 * Owner sends a draft for review. Free: the fixed launch fee is only due once the admin approves (§5),
 * and the plan caps how many dossiers may wait for review at the same time (§7: 1 / 3 / unlimited).
 */
export async function submit(req, res) {
  const p = await ownedProject(req)
  if (p.status !== 'draft') throw new ApiError(409, 'INVALID_TRANSITION')
  const plan = ownerPlan(req.user)
  if (plan.reviewSlots) {
    const waiting = await Project.count({ where: { ownerId: req.user.id, status: ['submitted', 'in_review'] } })
    if (waiting >= plan.reviewSlots) throw new ApiError(403, 'REVIEW_SLOTS', { limit: plan.reviewSlots, used: waiting, plan: plan.id })
  }
  // §5: the project identity is checked on its own. An ID must be on file, and the admin confirms it
  // with the project file (same review, two recorded decisions).
  const doc = await IdentityDocument.findOne({ where: { userId: req.user.id }, order: [['id', 'DESC']] })
  if (!doc) throw new ApiError(422, 'IDENTITY_REQUIRED', { identity: 'required' })
  // §5: the project must prove it exists (photo, quote or invoice) before the review starts.
  if (!(await ProjectProof.count({ where: { projectId: p.id } }))) throw new ApiError(422, 'PROOF_REQUIRED', { proof: 'required' })
  const [identity] = await ProjectIdentity.findOrCreate({ where: { projectId: p.id }, defaults: { identityDocumentId: doc.id } })
  if (identity.status === 'pending' && identity.identityDocumentId !== doc.id) await identity.update({ identityDocumentId: doc.id })
  await moveProject(p, 'submitted', { actor: req.user })
  const [view] = await loadProjects(req.user, { id: p.id })
  res.json({ project: view })
}

const COMPANY_KEYS = ['legalName', 'legalForm', 'matriculeFiscal', 'address', 'creationDate', 'managerName', 'activity']

/**
 * Owner sends the project back to review. changes_requested: only the fields the admin flagged may change.
 * rejected: a new submission, every field may change.
 */
export async function resubmit(req, res) {
  const p = await ownedProject(req)
  if (!['changes_requested', 'rejected'].includes(p.status)) throw new ApiError(409, 'INVALID_TRANSITION')
  if (!(await ProjectProof.count({ where: { projectId: p.id } }))) throw new ApiError(422, 'PROOF_REQUIRED', { proof: 'required' })
  let allowed = PROJECT_FIELDS
  if (p.status === 'changes_requested') {
    const v = await Verification.findOne({ where: { subjectType: 'project', subjectId: p.id }, order: [['id', 'DESC']] })
    allowed = v?.requestedChanges || []
  }
  const sent = Object.keys(req.body).filter((k) => req.body[k] !== undefined && k !== 'company')
  const sentCompany = Object.keys(req.body.company || {})
  const outside = [...sent.map((k) => (k === 'logoDataUrl' ? 'logo' : k)), ...sentCompany].filter((k) => !allowed.includes(k))
  if (outside.length) throw new ApiError(422, 'VALIDATION_ERROR', Object.fromEntries(outside.map((k) => [k, 'notRequested'])))
  const patch = {}
  for (const [k, v] of Object.entries(req.body)) {
    if (TEXT_FIELDS.includes(k)) patch[k] = text(v)
    else if (['name', 'sector', 'governorate', 'stage'].includes(k)) patch[k] = v
    else if (k === 'amountNeeded') patch[k] = Number(v)
  }
  if (req.body.logoDataUrl) {
    const old = p.logoKey
    patch.logoKey = await saveLogo(req.body.logoDataUrl)
    if (old) await storage.remove('public', old)
  }
  if (req.body.rne) {
    const current = p.companyId ? await Company.findByPk(p.companyId, { raw: true }) : {}
    const company = await companyFor(req.user, { ...current, ...req.body.company, rne: req.body.rne })
    Object.assign(patch, { rne: company.rne, companyId: company.id })
  } else if (sentCompany.length && p.companyId) {
    const company = await Company.findByPk(p.companyId)
    const merged = { ...company.get(), ...Object.fromEntries(COMPANY_KEYS.filter((k) => k in req.body.company).map((k) => [k, req.body.company[k]])) }
    await companyFor(req.user, merged) // same validation as at launch; updates the details while the RNE is unchecked
  }
  await sequelize.transaction(async (transaction) => {
    await p.update(patch, { transaction })
    await moveProject(p, 'submitted', { actor: req.user, transaction })
  })
  res.json({ ok: true })
}

// ---- proof that the project exists: private files, added before submission (or while fixing flagged fields) ----
const PROOF_STATUSES = ['draft', 'changes_requested', 'rejected']

/** POST /projects/:id/proofs (multipart: kind, proof). */
export async function addProof(req, res) {
  const p = await ownedProject(req)
  if (!PROOF_STATUSES.includes(p.status)) throw new ApiError(409, 'INVALID_TRANSITION')
  if (!PROOF_KINDS.includes(req.body.kind)) throw new ApiError(422, 'VALIDATION_ERROR', { kind: 'proofKind' })
  if ((await ProjectProof.count({ where: { projectId: p.id } })) >= MAX_PROOFS) throw new ApiError(409, 'PROOF_LIMIT', { max: MAX_PROOFS })
  const saved = await saveProjectProofFile(req.file, req.body.kind)
  const row = await ProjectProof.create({ projectId: p.id, kind: req.body.kind, name: saved.name, key: saved.key, uploadedBy: req.user.id })
  await audit(req.user.id, 'project.proof_added', 'project', p.id, { proofId: row.id, kind: row.kind })
  res.status(201).json({ proof: proofView(row) })
}

/** DELETE /projects/:id/proofs/:proofId */
export async function removeProof(req, res) {
  const p = await ownedProject(req)
  if (!PROOF_STATUSES.includes(p.status)) throw new ApiError(409, 'INVALID_TRANSITION')
  const row = await ProjectProof.findOne({ where: { id: req.params.proofId, projectId: p.id } })
  if (!row) throw new ApiError(404, 'NOT_FOUND')
  await row.destroy()
  await removeProjectProofFile(row.key)
  await audit(req.user.id, 'project.proof_removed', 'project', p.id, { proofId: row.id, kind: row.kind })
  res.json({ ok: true })
}

export async function toggleLike(req, res) {
  const where = { projectId: req.params.id, userId: req.user.id }
  const removed = await Like.destroy({ where })
  if (!removed) {
    if (!(await Project.findByPk(req.params.id))) throw new ApiError(404, 'NOT_FOUND')
    await Like.create(where)
  }
  res.json({ liked: !removed })
}

export async function report(req, res) {
  if (!(await Project.findByPk(req.params.id))) throw new ApiError(404, 'NOT_FOUND')
  const { reason, details = '' } = req.body
  await Report.create({ projectId: req.params.id, reporterId: req.user.id, reporterName: req.user.fullName, reason, details: text(details) })
  res.status(201).json({ ok: true })
}

/** Investor rates 1..5 (can change it; 0 removes it). */
export async function rate(req, res) {
  const { stars, comment = null } = req.body
  const project = await Project.findByPk(req.params.id)
  if (!project) throw new ApiError(404, 'NOT_FOUND')
  const where = { projectId: project.id, investorId: req.user.id }
  if (!stars) {
    await Rating.destroy({ where })
    return res.json({ stars: 0 })
  }
  // Stars + a written comment (20+ characters). New ratings and edits wait for the admin (status pending).
  if (!comment || String(comment).trim().length < 20) throw new ApiError(422, 'VALIDATION_ERROR', { comment: 'commentLength' })
  const existing = await Rating.findOne({ where })
  if (existing) await existing.update({ stars, comment: String(comment).trim(), status: 'pending', rejectionReason: null, moderatedBy: null, moderatedAt: null })
  else await Rating.create({ ...where, stars, comment: String(comment).trim(), status: 'pending' })
  await audit(req.user.id, 'rating.submitted', 'rating', (existing || (await Rating.findOne({ where }))).id, { stars })
  res.json({ stars, status: 'pending' })
}

export async function myRatings(req, res) {
  const rows = await Rating.findAll({ where: { investorId: req.user.id }, raw: true })
  res.json({ ratings: Object.fromEntries(rows.map((r) => [r.projectId, r.stars])) })
}

/** Ratings received by an owner across their projects (approved only). Admin may ask for any owner. */
export async function received(req, res) {
  let ownerId = req.user.id
  if (req.user.role === 'admin' && req.query.ownerEmail) ownerId = (await User.findOne({ where: { email: req.query.ownerEmail } }))?.id
  const projects = await Project.findAll({ where: { ownerId: ownerId ?? -1 }, raw: true })
  const ids = projects.map((p) => p.id)
  const rows = await Rating.findAll({ where: { projectId: ids, status: 'approved' }, include: [{ model: User, as: 'investor', attributes: ['id', 'fullName'] }], order: [['createdAt', 'DESC']] })
  const histogram = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  projects.forEach((p) => [1, 2, 3, 4, 5].forEach((k) => (histogram[k] += (p.seedRatings || {})[k] || 0)))
  rows.forEach((r) => (histogram[r.stars] += 1))
  const feedback = rows.filter((r) => r.comment).map((r) => ({ id: r.id, projectId: r.projectId, investorId: r.investorId, investorName: r.investor?.fullName, stars: r.stars, comment: r.comment, at: r.createdAt }))
  res.json({ histogram, ...ratingStats(histogram), feedback })
}

/** Investor portfolio: confirmed investments. */
export async function portfolio(req, res) {
  // Every ticket, with its state (§8): reserved, released in two steps, disputed, cancelled or refunded.
  const rows = await Investment.findAll({ where: { investorId: req.user.id }, order: [['date', 'DESC']], raw: true })
  const map = await projectsById(rows.map((r) => r.projectId), req.user)
  const items = rows.filter((r) => map[r.projectId]).map((r) => ({
    id: r.id, investorId: r.investorId, amount: r.amount, date: r.date, status: r.status || 'released_2',
    retractedAt: r.retractedAt, refundedAt: r.refundedAt, disputeOpenedAt: r.disputeOpenedAt, firstReleaseAt: r.firstReleaseAt, secondReleaseAt: r.secondReleaseAt,
    project: map[r.projectId],
  }))
  const kept = items.filter((i) => ['reserved', 'released_1', 'released_2', 'disputed'].includes(i.status))
  const bySector = {}
  kept.forEach((i) => (bySector[i.project.sector] = (bySector[i.project.sector] || 0) + i.amount))
  res.json({ items, total: kept.reduce((s, i) => s + i.amount, 0), count: new Set(kept.map((i) => i.project.id)).size, bySector })
}

export async function top5(req, res) {
  const rows = await Rating.findAll({ where: { investorId: req.user.id }, order: [['stars', 'DESC'], ['updatedAt', 'DESC']], limit: 5, raw: true })
  const map = await projectsById(rows.map((r) => r.projectId), req.user)
  res.json({ items: rows.filter((r) => map[r.projectId]).map((r) => ({ project: map[r.projectId], stars: r.stars })) })
}

/** Admin decision on a project: in_review | approved | changes_requested (flagged fields) | rejected (reason required). */
export async function moderate(req, res) {
  const { status, reason = '' } = req.body
  const p = await Project.findByPk(req.params.id)
  if (!p) throw new ApiError(404, 'NOT_FOUND')
  await sequelize.transaction((transaction) => moveProject(p, status, { actor: req.user, note: reason, requestedChanges: req.body.requestedChanges || null, transaction }))
  const [view] = await loadProjects(req.user, { id: p.id })
  res.json({ project: view })
}

export async function reports(req, res) {
  const rows = await Report.findAll({ order: [['createdAt', 'DESC']], raw: true })
  const map = await projectsById(rows.map((r) => r.projectId), req.user)
  res.json({ reports: rows.map((r) => ({ id: r.id, projectId: r.projectId, project: map[r.projectId] || null, reason: r.reason, details: r.details, reporterId: r.reporterId, reporterName: r.reporterName, at: r.createdAt, status: r.status })) })
}

export async function setReportStatus(req, res) {
  const r = await Report.findByPk(req.params.id)
  if (!r) throw new ApiError(404, 'NOT_FOUND')
  await r.update({ status: req.body.status })
  await audit(req.user.id, 'report.status', 'report', r.id, { status: req.body.status })
  res.json({ ok: true })
}
