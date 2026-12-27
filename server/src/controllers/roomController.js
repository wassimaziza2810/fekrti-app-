// Admin Verification Room (brief v3 §4): queue, cases, decisions with a checklist, RNE status, rating moderation, RNE conflicts.
import { Op } from 'sequelize'
import { ApiError } from '../middlewares/index.js'
import { sequelize, User, Project, Company, IdentityDocument, InvestorProfile, Rating, RneConflict, AuditLog, Payment, ProjectIdentity, ProjectProof } from '../models/index.js'
import { moveProject, moveUser } from '../services/workflow.js'
import { audit, notify, track } from '../services/record.js'
import { loadProjects } from '../services/views.js'
import { lookup } from '../services/rneService.js'
import { effectivePlan } from '../services/pricing.js'
import { CONTENT_TYPES, storage } from '../services/storage.js'
import { proofView } from '../services/proofs.js'

const DAY = 86400000
const PRIORITY = { proplus: 0, pro: 1, basic: 2 }
const like = (q) => `%${String(q).replace(/[\\%_]/g, (c) => '\\' + c)}%`

/** Oldest first; among items of the same age (in days), Pro+ and Pro come first. */
const byQueueOrder = (a, b) => {
  const da = Math.floor((Date.now() - new Date(a.waitingSince)) / DAY)
  const db = Math.floor((Date.now() - new Date(b.waitingSince)) / DAY)
  return db - da || (PRIORITY[a.plan] ?? 2) - (PRIORITY[b.plan] ?? 2) || new Date(a.waitingSince) - new Date(b.waitingSince)
}

async function rneStatusOf(userIds) {
  const companies = await Company.findAll({ where: { ownerUserId: userIds }, order: [['id', 'DESC']], raw: true })
  return Object.fromEntries(userIds.map((id) => [id, companies.find((c) => c.ownerUserId === id) || null]))
}

async function queue(tab, q) {
  if (tab === 'owners' || tab === 'investors') {
    const where = { role: tab === 'owners' ? 'owner' : 'investor', verificationStatus: 'pending' }
    if (q) where[Op.or] = [{ fullName: { [Op.like]: like(q) } }, { email: { [Op.like]: like(q) } }]
    const users = await User.findAll({ where })
    const docs = await IdentityDocument.findAll({ where: { userId: users.map((u) => u.id) }, order: [['id', 'DESC']], raw: true })
    const companies = await rneStatusOf(users.map((u) => u.id))
    return users.map((u) => {
      const doc = docs.find((d) => d.userId === u.id)
      return { kind: tab === 'owners' ? 'owner' : 'investor', id: String(u.id), name: u.fullName, email: u.email, plan: u.role === 'owner' ? effectivePlan(u) : null, rne: companies[u.id]?.rne || null, rneStatus: companies[u.id]?.rneStatus || null, waitingSince: doc?.updatedAt || u.updatedAt }
    })
  }
  if (tab === 'projects') {
    const where = { status: ['submitted', 'in_review'] }
    if (q) where[Op.or] = [{ name: { [Op.like]: like(q) } }, { rne: { [Op.like]: like(q) } }, { '$owner.fullName$': { [Op.like]: like(q) } }, { '$owner.email$': { [Op.like]: like(q) } }]
    const rows = await Project.findAll({ where, include: [{ model: User, as: 'owner', attributes: ['id', 'fullName', 'email', 'subscriptionPlan', 'verificationStatus'] }, { model: Company, as: 'company', attributes: ['rne', 'rneStatus'] }] })
    return rows.map((p) => ({ kind: 'project', id: p.id, name: p.name, email: p.owner?.email, owner: p.owner?.fullName, ownerStatus: p.owner?.verificationStatus, plan: effectivePlan(p.owner), rne: p.company?.rne || p.rne, rneStatus: p.company?.rneStatus || 'not_checked', status: p.status, waitingSince: p.updatedAt }))
  }
  if (tab === 'ratings') {
    const rows = await Rating.findAll({ where: { status: 'pending' }, include: [{ model: User, as: 'investor', attributes: ['id', 'fullName', 'email'] }] })
    const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId) }, attributes: ['id', 'name'], raw: true })
    return rows
      .map((r) => ({ kind: 'rating', id: String(r.id), name: r.investor?.fullName, email: r.investor?.email, project: projects.find((p) => p.id === r.projectId)?.name, projectId: r.projectId, stars: r.stars, comment: r.comment, waitingSince: r.updatedAt }))
      .filter((r) => !q || [r.name, r.email, r.project].join(' ').toLowerCase().includes(String(q).toLowerCase()))
  }
  if (tab === 'conflicts') {
    const rows = await RneConflict.findAll({ where: { status: 'open' }, include: [{ model: User, as: 'attempter', attributes: ['id', 'fullName', 'email', 'role'] }, { model: Company, as: 'existingCompany', include: [{ model: User, as: 'owner', attributes: ['id', 'fullName', 'email', 'role'] }] }] })
    return rows
      .map((c) => ({
        kind: 'conflict', id: String(c.id), rne: c.rne, waitingSince: c.createdAt,
        attempt: c.attempter && { id: c.attempter.id, name: c.attempter.fullName, email: c.attempter.email, role: c.attempter.role },
        existing: c.existingCompany && { legalName: c.existingCompany.legalName, rneStatus: c.existingCompany.rneStatus, owner: c.existingCompany.owner && { id: c.existingCompany.owner.id, name: c.existingCompany.owner.fullName, email: c.existingCompany.owner.email, role: c.existingCompany.owner.role } },
      }))
      .filter((c) => !q || [c.rne, c.attempt?.name, c.attempt?.email, c.existing?.owner?.email].join(' ').toLowerCase().includes(String(q).toLowerCase()))
  }
  throw new ApiError(422, 'VALIDATION_ERROR', { tab: 'tab' })
}

export const TABS = ['owners', 'investors', 'projects', 'ratings', 'conflicts']

export async function list(req, res) {
  const items = await queue(req.query.tab || 'owners', req.query.q?.trim())
  res.json({ items: items.sort(byQueueOrder) })
}

/** Pending counts per tab, for the tabs and the navbar badge. */
export async function counts(_req, res) {
  const [owners, investors, projects, ratings, conflicts] = await Promise.all([
    User.count({ where: { role: 'owner', verificationStatus: 'pending' } }),
    User.count({ where: { role: 'investor', verificationStatus: 'pending' } }),
    Project.count({ where: { status: ['submitted', 'in_review'] } }),
    Rating.count({ where: { status: 'pending' } }),
    RneConflict.count({ where: { status: 'open' } }),
  ])
  res.json({ owners, investors, projects, ratings, conflicts, total: owners + investors + projects + ratings + conflicts })
}

/** History of a case from the audit log (append-only). */
async function history(subjects) {
  const rows = await AuditLog.findAll({ where: { [Op.or]: subjects.map(([subjectType, subjectId]) => ({ subjectType, subjectId: String(subjectId) })) }, order: [['id', 'DESC']], limit: 100, raw: true })
  const actors = await User.findAll({ where: { id: [...new Set(rows.map((r) => r.actorId).filter(Boolean))] }, attributes: ['id', 'fullName', 'role'], raw: true })
  return rows.map((r) => ({ id: r.id, action: r.action, at: r.at, meta: r.meta, actor: actors.find((a) => a.id === r.actorId)?.fullName || 'Fekrti' }))
}

const companyView = (c) => c && { id: c.id, legalName: c.legalName, legalForm: c.legalForm, rne: c.rne, matriculeFiscal: c.matriculeFiscal, address: c.address, governorate: c.governorate, creationDate: c.creationDate, managerName: c.managerName, activity: c.activity, rneStatus: c.rneStatus, rneNote: c.rneNote, rneCheckedAt: c.rneCheckedAt }

/** Identity document for the admin: metadata + file ids served by GET /admin/files/:id (never storage keys). */
const identityView = (d) =>
  d && { id: d.id, type: d.type, documentNumber: d.documentNumber, fullNameOnId: d.fullNameOnId, birthDate: d.birthDate, expiryDate: d.expiryDate, status: d.status, receivedAt: d.updatedAt, purgeAfter: d.purgeAfter, files: ['cinFront', 'cinBack', 'passport'].filter((slot) => d.files?.[slot]).map((slot) => ({ slot, id: `${d.id}-${slot}` })) }

export async function userCase(req, res) {
  const u = await User.findByPk(req.params.id)
  if (!u || u.role === 'admin') throw new ApiError(404, 'NOT_FOUND')
  const [doc, profile, companies, projects] = await Promise.all([
    IdentityDocument.findOne({ where: { userId: u.id }, order: [['id', 'DESC']] }),
    u.role === 'investor' ? InvestorProfile.findByPk(u.id) : null,
    Company.findAll({ where: { ownerUserId: u.id } }),
    Project.findAll({ where: { ownerId: u.id }, attributes: ['id', 'name', 'status', 'sector'], raw: true }),
  ])
  res.json({
    user: { id: u.id, fullName: u.fullName, email: u.email, role: u.role, phone: u.phone, governorate: u.governorate, plan: u.subscriptionPlan, verificationStatus: u.verificationStatus, isVerified: u.isVerified, createdAt: u.createdAt },
    identity: identityView(doc),
    investor: profile && { kind: profile.kind, companyId: profile.companyId, organization: profile.organization },
    companies: companies.map(companyView),
    projects,
    history: await history([['user', u.id], ...(doc ? [['identity_document', doc.id]] : [])]),
  })
}

/** Opening a submitted project starts its review (submitted -> in_review). */
export async function projectCase(req, res) {
  const p = await Project.findByPk(req.params.id)
  if (!p) throw new ApiError(404, 'NOT_FOUND')
  if (p.status === 'submitted') await moveProject(p, 'in_review', { actor: req.user })
  const [project] = await loadProjects(req.user, { id: p.id })
  const owner = await User.findByPk(p.ownerId)
  const [doc, company, payments, projectIdentity, lastDossier, proofs] = await Promise.all([
    IdentityDocument.findOne({ where: { userId: p.ownerId }, order: [['id', 'DESC']] }),
    p.companyId ? Company.findByPk(p.companyId) : null,
    Payment.findAll({ where: { projectId: p.id }, order: [['id', 'DESC']], raw: true }),
    ProjectIdentity.findOne({ where: { projectId: p.id } }),
    // §9: the four criteria live in the append-only journal, the total in projects.dossierScore.
    AuditLog.findOne({ where: { action: 'project.dossier', subjectType: 'project', subjectId: String(p.id) }, order: [['id', 'DESC']], raw: true }),
    ProjectProof.findAll({ where: { projectId: p.id }, order: [['id', 'ASC']], raw: true }),
  ])
  res.json({
    project,
    owner: { id: owner.id, fullName: owner.fullName, email: owner.email, plan: owner.subscriptionPlan, verificationStatus: owner.verificationStatus, nameOnId: doc?.fullNameOnId || null },
    identity: identityView(doc),
    projectIdentity: projectIdentity && { status: projectIdentity.status, note: projectIdentity.note, reviewedAt: projectIdentity.reviewedAt },
    dossier: p.dossierScore,
    dossierParts: lastDossier?.meta || null,
    company: companyView(company),
    proofs: proofs.map(proofView),
    payments: payments.map((x) => ({ id: x.id, purpose: x.purpose, amount: x.amount, status: x.status, providerPaymentId: x.providerPaymentId, createdAt: x.createdAt })),
    rneLookup: company ? await lookup(company.rne) : null,
    history: await history([['project', p.id], ...(company ? [['company', company.id]] : [])]),
  })
}

const checklistOk = (checklist) => !checklist || (typeof checklist === 'object' && !Array.isArray(checklist))

export async function decideUser(req, res) {
  const u = await User.findByPk(req.params.id)
  if (!u || u.role === 'admin') throw new ApiError(404, 'NOT_FOUND')
  const { status, note = '', requestedChanges = null, checklist = null } = req.body
  if (!checklistOk(checklist)) throw new ApiError(422, 'VALIDATION_ERROR', { checklist: 'checklist' })
  await sequelize.transaction((transaction) => moveUser(u, status, { actor: req.user, note, requestedChanges, checklist, transaction }))
  res.json({ ok: true, status: u.verificationStatus })
}

export async function decideProject(req, res) {
  const p = await Project.findByPk(req.params.id)
  if (!p) throw new ApiError(404, 'NOT_FOUND')
  const { status, note = '', requestedChanges = null, checklist = null } = req.body
  if (!checklistOk(checklist)) throw new ApiError(422, 'VALIDATION_ERROR', { checklist: 'checklist' })
  // §5: approving the file confirms the project identity (the owner's document must be on file) and the proof
  // that the project exists (photo, quote or invoice).
  const doc = status === 'approved' ? await IdentityDocument.findOne({ where: { userId: p.ownerId }, order: [['id', 'DESC']] }) : null
  if (status === 'approved' && !doc) throw new ApiError(409, 'IDENTITY_REQUIRED')
  if (status === 'approved' && !(await ProjectProof.count({ where: { projectId: p.id } }))) throw new ApiError(422, 'PROOF_REQUIRED', { proof: 'required' })
  await sequelize.transaction(async (transaction) => {
    await moveProject(p, status, { actor: req.user, note, requestedChanges, checklist, transaction })
    const decision = { note: note.trim() || null, reviewedBy: req.user.id, reviewedAt: new Date() }
    if (status === 'approved') {
      const [row] = await ProjectIdentity.findOrCreate({ where: { projectId: p.id }, defaults: { identityDocumentId: doc.id }, transaction })
      await row.update({ identityDocumentId: doc.id, status: 'confirmed', ...decision }, { transaction })
    } else if (status === 'rejected') {
      await ProjectIdentity.update({ status: 'rejected', ...decision }, { where: { projectId: p.id }, transaction })
    }
  })
  res.json({ ok: true, status: p.status })
}

/** §9: the project-file quality grid, 0-25 per criterion, summed into projects.dossierScore (0-100). */
export const DOSSIER_CRITERIA = ['clarity', 'market', 'figures', 'team']
export const DOSSIER_STATUSES = ['submitted', 'in_review', 'approved']

/** GET /admin/proofs/:id — private proof file, admin only, audited, never cached. */
export async function proofFile(req, res) {
  const row = await ProjectProof.findByPk(req.params.id)
  if (!row) throw new ApiError(404, 'NOT_FOUND')
  let buffer
  try {
    buffer = await storage.read('private', row.key)
  } catch {
    throw new ApiError(404, 'NOT_FOUND')
  }
  await audit(req.user.id, 'proof.viewed', 'project', row.projectId, { proofId: row.id, kind: row.kind })
  res.set({
    'Content-Type': CONTENT_TYPES[row.key.split('.').pop()],
    'Content-Disposition': 'inline',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  })
  res.send(buffer)
}

export async function setDossier(req, res) {
  const p = await Project.findByPk(req.params.id)
  if (!p) throw new ApiError(404, 'NOT_FOUND')
  if (!DOSSIER_STATUSES.includes(p.status)) throw new ApiError(409, 'INVALID_TRANSITION')
  const parts = Object.fromEntries(DOSSIER_CRITERIA.map((k) => [k, Number(req.body[k]) || 0]))
  const total = DOSSIER_CRITERIA.reduce((sum, k) => sum + parts[k], 0)
  const from = p.dossierScore
  // Score and journal move together: a score that fed the ranking must never exist without its audit row.
  await sequelize.transaction(async (transaction) => {
    await p.update({ dossierScore: total }, { transaction })
    await audit(req.user.id, 'project.dossier', 'project', p.id, { ...parts, total, from }, { transaction })
  })
  res.json({ dossier: total, parts, from })
}

/** RNE status set by hand after checking the official register. */
export async function setRneStatus(req, res) {
  const c = await Company.findByPk(req.params.id)
  if (!c) throw new ApiError(404, 'NOT_FOUND')
  const { rneStatus, rneNote = '' } = req.body
  const from = c.rneStatus
  await c.update({ rneStatus, rneNote: rneNote.trim() || null, rneCheckedAt: new Date(), rneCheckedBy: req.user.id })
  await audit(req.user.id, 'rne.status', 'company', c.id, { from, to: rneStatus, ...(rneNote.trim() && { note: rneNote.trim() }) })
  res.json({ company: companyView(c) })
}

/** Rating moderation: only approved ratings count in averages, rankings and "ratings received". */
export async function moderateRating(req, res) {
  const r = await Rating.findByPk(req.params.id)
  if (!r) throw new ApiError(404, 'NOT_FOUND')
  if (r.status !== 'pending') throw new ApiError(409, 'INVALID_TRANSITION')
  const { status, reason = '' } = req.body
  if (status === 'rejected' && !reason.trim()) throw new ApiError(422, 'REASON_REQUIRED')
  await r.update({ status, rejectionReason: status === 'rejected' ? reason.trim() : null, moderatedBy: req.user.id, moderatedAt: new Date() })
  await audit(req.user.id, `rating.${status}`, 'rating', r.id, status === 'rejected' ? { reason: reason.trim() } : null)
  const project = await Project.findByPk(r.projectId, { attributes: ['id', 'ownerId', 'sector'] })
  const investor = await User.findByPk(r.investorId, { attributes: ['id', 'fullName'] })
  if (status === 'approved') {
    await notify(project.ownerId, 'newRating', { projectId: project.id, actor: investor.fullName, stars: r.stars })
    track('rating_submitted', r.investorId, { stars: r.stars, sector: project.sector })
  }
  await notify(r.investorId, status === 'approved' ? 'ratingApproved' : 'ratingRejected', { projectId: project.id, meta: status === 'rejected' ? { reason: reason.trim() } : null })
  res.json({ ok: true })
}

export async function setConflictStatus(req, res) {
  const c = await RneConflict.findByPk(req.params.id)
  if (!c) throw new ApiError(404, 'NOT_FOUND')
  await c.update({ status: req.body.status, note: req.body.note || null })
  await audit(req.user.id, `rne_conflict.${req.body.status}`, 'rne_conflict', c.id, req.body.note ? { note: req.body.note } : null)
  res.json({ ok: true })
}
