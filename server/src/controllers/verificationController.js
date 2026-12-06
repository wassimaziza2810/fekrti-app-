// Identity documents (private files), companies and RNE rules, public logos.
import jwt from 'jsonwebtoken'
import { ApiError } from '../middlewares/index.js'
import { sequelize, IdentityDocument, Company, RneConflict, User, InvestorProfile, AuditLog } from '../models/index.js'
import { storage, CONTENT_TYPES } from '../services/storage.js'
import { sniff, stripMetadata } from '../services/files.js'
import { isValidRne, matriculeMatches, normalizeRne } from '../services/rneService.js'
import { audit } from '../services/record.js'
import { moveUser, latestDecision } from '../services/workflow.js'
import { investorLimits } from '../services/pricing.js'
import { verifyNow } from '../services/instantVerification.js'

const SLOTS = { cin: ['cinFront', 'cinBack'], passport: ['passport'] }
const today = () => new Date().toISOString().slice(0, 10)
const yearsSince = (iso) => {
  const b = new Date(iso)
  const n = new Date()
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0)
}

/** What the owner/investor may see about their ID: never the files, only that they were received + the status. */
export const publicIdentity = (doc) => doc && { id: doc.id, type: doc.type, status: doc.status, receivedAt: doc.updatedAt, filesReceived: Boolean(doc.files) || doc.status === 'verified' }

export const latestIdentity = (userId) => IdentityDocument.findOne({ where: { userId }, order: [['id', 'DESC']] })

export async function myIdentity(req, res) {
  res.json({ identity: publicIdentity(await latestIdentity(req.user.id)) })
}

/** multipart: type, documentNumber, fullNameOnId, birthDate, expiryDate? + files cinFront/cinBack or passport. */
export async function uploadIdentity(req, res) {
  const { type, fullNameOnId, birthDate, expiryDate } = req.body
  const documentNumber = String(req.body.documentNumber || '').toUpperCase().replace(/\s/g, '')
  const fields = {}
  if (!SLOTS[type]) fields.type = 'idType'
  if (type === 'cin' && !/^\d{8}$/.test(documentNumber)) fields.documentNumber = 'cin'
  if (type === 'passport' && !/^[A-Z0-9]{6,9}$/.test(documentNumber)) fields.documentNumber = 'passportNumber'
  if (!fullNameOnId || String(fullNameOnId).trim().length < 2) fields.fullNameOnId = 'required'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate || '') || Number.isNaN(Date.parse(birthDate))) fields.birthDate = 'date'
  else if (yearsSince(birthDate) < 18) fields.birthDate = 'adult'
  if (type === 'passport') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate || '')) fields.expiryDate = 'date'
    else if (expiryDate <= today()) fields.expiryDate = 'expired'
  }
  const files = {}
  for (const slot of SLOTS[type] || []) {
    const f = req.files?.[slot]?.[0]
    const ext = f && sniff(f.buffer)
    if (!f) fields[slot] = 'required'
    else if (!ext || ext === 'webp') fields[slot] = 'fileType' // JPEG, PNG or PDF only, checked by content
    else files[slot] = { buffer: stripMetadata(f.buffer, ext), ext }
  }
  // A company investor needs the company (RNE) on file before the ID goes to review.
  if (req.user.role === 'investor') {
    const profile = await InvestorProfile.findByPk(req.user.id)
    if (profile?.kind === 'company' && !profile.companyId) fields.company = 'required'
  }
  if (Object.keys(fields).length) throw new ApiError(422, 'VALIDATION_ERROR', fields)

  const previous = await latestIdentity(req.user.id)
  if (previous?.status === 'verified' || req.user.verificationStatus === 'verified') throw new ApiError(409, 'ALREADY_VERIFIED')

  const keys = {}
  for (const [slot, f] of Object.entries(files)) keys[slot] = await storage.put('private', f.buffer, f.ext)
  const values = { type, documentNumber, fullNameOnId: String(fullNameOnId).trim().slice(0, 120), birthDate, expiryDate: type === 'passport' ? expiryDate : null, files: keys, status: 'pending', reviewedBy: null, reviewedAt: null, purgeAfter: null }
  let doc
  if (previous) {
    // A new submission replaces the files of the previous one (pending, rejected or changes requested).
    for (const key of Object.values(previous.files || {})) await storage.remove('private', key)
    doc = await previous.update(values)
  } else doc = await IdentityDocument.create({ ...values, userId: req.user.id })
  await audit(req.user.id, 'identity.submitted', 'identity_document', doc.id, { type })
  await moveUser(req.user, 'pending', { actor: req.user })
  res.status(201).json({ identity: publicIdentity(doc), user: req.user })
}

// Timeline steps the owner/investor may see (no admin names, no files).
const TIMELINE_ACTIONS = ['identity.submitted', 'verification.pending', 'verification.changes_requested', 'verification.verified', 'verification.rejected']

/** GET /me/verification: status, ID review, company, latest decision (with flagged fields) and the timeline. */
export async function myVerification(req, res) {
  const user = req.user
  const [identity, decision, profile, companies, events] = await Promise.all([
    latestIdentity(user.id),
    latestDecision(user.role, user.id),
    user.role === 'investor' ? InvestorProfile.findByPk(user.id) : null,
    Company.findAll({ where: { ownerUserId: user.id }, attributes: ['id', 'legalName', 'legalForm', 'rne', 'matriculeFiscal', 'address', 'governorate', 'creationDate', 'managerName', 'activity', 'rneStatus'], raw: true }),
    AuditLog.findAll({ where: { subjectType: ['user', 'identity_document'], action: TIMELINE_ACTIONS }, order: [['id', 'ASC']], raw: true }),
  ])
  const mine = events.filter((e) => (e.subjectType === 'user' ? e.subjectId === String(user.id) : identity && e.subjectId === String(identity.id)))
  res.json({
    status: user.verificationStatus,
    identity: publicIdentity(identity),
    decision,
    investor: profile && { kind: profile.kind, companyId: profile.companyId, ticketMin: profile.ticketMin, ticketMax: profile.ticketMax },
    companies,
    timeline: [{ action: 'account.created', at: user.createdAt }, ...mine.map((e) => ({ action: e.action, at: e.at }))],
  })
}

/** Investor: individual or company (company details + RNE, same rules as owners). */
export async function updateInvestorProfile(req, res) {
  const { kind, company } = req.body
  if (req.user.verificationStatus === 'verified' || req.user.verificationStatus === 'pending') throw new ApiError(409, 'INVALID_TRANSITION')
  await sequelize.transaction(async (transaction) => {
    const [profile] = await InvestorProfile.findOrCreate({ where: { userId: req.user.id }, defaults: { joinedAt: new Date() }, transaction })
    let companyId = null
    if (kind === 'company') companyId = (await companyFor(req.user, company, transaction)).id
    await profile.update({ kind, companyId }, { transaction })
  })
  res.json({ ok: true })
}

/**
 * Investor: skip the review queue once the ID is on file. Pro+ is free; Pro pays 10 TND through POST /payments
 * (purpose 'verification'), so only the free path lands here.
 */
export async function instantVerify(req, res) {
  const user = req.user
  if (user.role !== 'investor') throw new ApiError(403, 'FORBIDDEN')
  if (user.isVerified) throw new ApiError(409, 'ALREADY_VERIFIED')
  const plan = investorLimits(user)
  if (!plan.instantVerification) throw new ApiError(403, 'PLAN_LIMIT', { plan: plan.id })
  if (plan.verificationFee) throw new ApiError(402, 'PAYMENT_REQUIRED', { amount: plan.verificationFee })
  const doc = await latestIdentity(user.id)
  if (!doc || doc.status === 'verified') throw new ApiError(409, 'INVALID_TRANSITION')
  await verifyNow(user)
  res.json({ user: await User.findByPk(user.id), identity: publicIdentity(doc) })
}

/**
 * GET /api/admin/files/:id  (id = "<identityDocumentId>-<slot>", e.g. 12-cinFront).
 * Admin JWT only: anything else gets 403, even without a token. Every view is audited.
 */
export async function adminFile(req, res) {
  let admin = null
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    const { sub } = jwt.verify(token || '', process.env.JWT_SECRET)
    admin = await User.findByPk(sub)
  } catch {
    /* falls through to 403 */
  }
  if (admin?.role !== 'admin') throw new ApiError(403, 'FORBIDDEN')
  const m = /^(\d+)-(cinFront|cinBack|passport)$/.exec(req.params.id)
  const doc = m && (await IdentityDocument.findByPk(m[1]))
  const key = doc?.files?.[m?.[2]]
  if (!key) throw new ApiError(404, 'NOT_FOUND')
  const buffer = await storage.read('private', key)
  await audit(admin.id, 'file.viewed', 'identity_document', doc.id, { slot: m[2], userId: doc.userId })
  res.set({ 'Content-Type': CONTENT_TYPES[key.split('.').pop()], 'Content-Disposition': 'inline', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' })
  res.send(buffer)
}

/** Public project logos (cross-origin images, cacheable: the key changes when the logo changes). */
export async function logo(req, res) {
  let buffer
  try {
    buffer = await storage.read('public', req.params.key)
  } catch {
    throw new ApiError(404, 'NOT_FOUND')
  }
  res.set({ 'Content-Type': CONTENT_TYPES[req.params.key.split('.').pop()], 'Cache-Control': 'public, max-age=604800, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' })
  res.send(buffer)
}

/** Live check while typing. Says only whether the RNE is free for this user — never who owns it. */
export async function rneAvailable(req, res) {
  const rne = normalizeRne(req.query.rne)
  if (!isValidRne(rne)) throw new ApiError(422, 'VALIDATION_ERROR', { rne: 'rne' })
  const company = await Company.findOne({ where: { rne }, attributes: ['ownerUserId'] })
  res.json({ available: !company || company.ownerUserId === req.user.id })
}

export const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'snc', 'sole', 'other']

/**
 * Find or create the requester's company for an RNE. Another user's RNE -> recorded conflict + 409 RNE_TAKEN.
 * Throws VALIDATION_ERROR with field codes for bad company data.
 */
export async function companyFor(user, input = {}, transaction) {
  const rne = normalizeRne(input.rne)
  const fields = {}
  if (!isValidRne(rne)) fields.rne = 'rne'
  if (!input.legalName || String(input.legalName).trim().length < 2) fields.legalName = 'required'
  if (!LEGAL_FORMS.includes(input.legalForm)) fields.legalForm = 'required'
  if (!matriculeMatches(input.matriculeFiscal, rne)) fields.matriculeFiscal = 'matricule'
  if (input.creationDate && (Number.isNaN(Date.parse(input.creationDate)) || input.creationDate > today())) fields.creationDate = 'date'
  if (Object.keys(fields).length) throw new ApiError(422, 'VALIDATION_ERROR', fields)

  const values = {
    legalName: String(input.legalName).trim().slice(0, 160), legalForm: input.legalForm, matriculeFiscal: input.matriculeFiscal ? normalizeRne(input.matriculeFiscal).slice(0, 20) : null,
    address: input.address ? String(input.address).trim().slice(0, 255) : null, governorate: input.governorate || null, creationDate: input.creationDate || null,
    managerName: input.managerName ? String(input.managerName).trim().slice(0, 120) : null, activity: input.activity ? String(input.activity).trim().slice(0, 160) : null,
  }
  const existing = await Company.findOne({ where: { rne }, transaction })
  if (existing && existing.ownerUserId !== user.id) {
    const conflict = await RneConflict.create({ rne, attemptedBy: user.id, existingCompanyId: existing.id })
    await audit(user.id, 'rne.conflict', 'rne_conflict', conflict.id, { rne })
    throw new ApiError(409, 'RNE_TAKEN', { rne: 'rneTaken' })
  }
  if (existing) {
    // Details can still change until the admin has checked the RNE.
    if (existing.rneStatus !== 'verified') await existing.update(values, { transaction })
    return existing
  }
  try {
    return await Company.create({ ...values, rne, ownerUserId: user.id }, { transaction })
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') throw new ApiError(409, 'RNE_TAKEN', { rne: 'rneTaken' }) // lost a race
    throw err
  }
}
