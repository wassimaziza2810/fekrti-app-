// The two verification state machines (brief v3 §3). Every transition is checked here, writes an AuditLog row
// and a Notification, and admin decisions also write a Verification record (the case history).
import { ApiError } from '../middlewares/index.js'
import { Verification, IdentityDocument, User } from '../models/index.js'
import { audit, notify, track } from './record.js'
import { refundFeeIfUnder30 } from './refunds.js'
import { refundReserved } from './investmentPayments.js'
import { SHARE_DEFAULT_PCT } from './share.js'
import { ownerPlan } from './pricing.js'

const DAY = 86400000
const days = (name, fallback) => Number(process.env[name]) || fallback
const text = (v) => (v ? { fr: v, en: v, ar: v } : null)

// ---- projects ----
export const PROJECT_FLOW = {
  draft: ['submitted'],
  submitted: ['in_review', 'approved', 'changes_requested', 'rejected'],
  in_review: ['approved', 'changes_requested', 'rejected'],
  changes_requested: ['submitted'], // the owner fixed the flagged fields
  rejected: ['submitted'], // a new submission
  approved: ['unfunded', 'rejected'], // unfunded: funding window ended (daily job); rejected: taken down by the admin
  unfunded: [],
}
const PROJECT_NOTE = { submitted: 'projectSubmitted', in_review: 'projectInReview', approved: 'projectApproved', changes_requested: 'projectChangesRequested', rejected: 'projectRejected', unfunded: 'projectUnfunded' }
const ADMIN_DECISIONS = ['approved', 'changes_requested', 'rejected']

/** Project fields the admin can flag, and that the owner may then change. */
export const PROJECT_FIELDS = ['name', 'tagline', 'pitch', 'problem', 'solution', 'useOfFunds', 'amountNeeded', 'sector', 'governorate', 'stage', 'logo', 'rne', 'legalName', 'legalForm', 'matriculeFiscal', 'address', 'creationDate', 'managerName', 'activity', 'proof']

export async function moveProject(project, to, { actor = null, note = '', requestedChanges = null, checklist = null, transaction } = {}) {
  const from = project.status
  if (!PROJECT_FLOW[from]?.includes(to)) throw new ApiError(409, 'INVALID_TRANSITION')
  if (to === 'rejected' && !note.trim()) throw new ApiError(422, 'REASON_REQUIRED')
  if (to === 'changes_requested' && !requestedChanges?.length) throw new ApiError(422, 'VALIDATION_ERROR', { requestedChanges: 'required' })
  const now = new Date()
  const patch = { status: to }
  if (to === 'approved') {
    // The revenue-share percentage is chosen by the owner and frozen here (§11): it can never be lowered later.
    patch.revenueSharePct = project.revenueSharePct || SHARE_DEFAULT_PCT
    // The owner plan's commission is frozen at the same moment (§7): a later plan change never rewrites it.
    const owner = await User.findByPk(project.ownerId, { transaction })
    patch.commissionPct = ownerPlan(owner).commissionPct
    // The project identity is part of the same review (§5): approving the file confirms it.
    patch.identityConfirmedAt = project.identityConfirmedAt || now
    // Publication waits for the fixed launch fee: the owner never pays for a project that was refused (§5).
    patch.publishedAt = null
    patch.fundingDeadline = null
    patch.rejectionReason = null
  }
  if (to === 'rejected') patch.rejectionReason = text(note.trim())
  if (to === 'submitted') patch.rejectionReason = null
  await project.update(patch, { transaction })
  if (ADMIN_DECISIONS.includes(to)) {
    await Verification.create({ subjectType: 'project', subjectId: project.id, status: to, checklist, decisionNote: note.trim() || null, requestedChanges, decidedBy: actor?.id, decidedAt: now }, { transaction })
  }
  await audit(actor?.id, `project.${to}`, 'project', project.id, { from, ...(note && { note }), ...(requestedChanges && { requestedChanges }) }, { transaction })
  if (!PROJECT_NOTE[to]) throw new Error(`no notification type for ${to}`)
  await notify(project.ownerId, PROJECT_NOTE[to], { projectId: project.id, meta: requestedChanges ? { fields: requestedChanges } : null }, { transaction })
  if (to === 'approved') track('project_approved', project.ownerId, { sector: project.sector })
  // All or nothing (§8): every reserved ticket goes back to its investor, and under 30 % half of the fee comes back (§5).
  if (to === 'unfunded') {
    await refundReserved(project.id, { transaction })
    await refundFeeIfUnder30(project, { transaction })
  }
  return project
}

// ---- users (owners and investors) ----
export const USER_FLOW = {
  unverified: ['pending'],
  pending: ['verified', 'changes_requested', 'rejected'],
  changes_requested: ['pending'],
  rejected: ['pending'],
  verified: ['rejected'], // the admin can revoke a verification
}
const USER_NOTE = { verified: 'verificationApproved', changes_requested: 'verificationChangesRequested', rejected: 'verificationRejected' }

/** ID fields the admin can flag for a new upload. */
export const IDENTITY_FIELDS = ['type', 'documentNumber', 'fullNameOnId', 'birthDate', 'expiryDate', 'cinFront', 'cinBack', 'passport', 'company']

export async function moveUser(user, to, { actor = null, note = '', requestedChanges = null, checklist = null, transaction } = {}) {
  const from = user.verificationStatus || 'unverified'
  if (from === to && to === 'pending') return user // a new upload while already waiting
  if (!USER_FLOW[from]?.includes(to)) throw new ApiError(409, 'INVALID_TRANSITION')
  if (to === 'rejected' && !note.trim()) throw new ApiError(422, 'REASON_REQUIRED')
  if (to === 'changes_requested' && !requestedChanges?.length) throw new ApiError(422, 'VALIDATION_ERROR', { requestedChanges: 'required' })
  const now = new Date()
  await user.update({ verificationStatus: to, isVerified: to === 'verified' }, { transaction })
  if (to !== 'pending') {
    // Decision on the ID: files are purged ID_RETENTION_DAYS after a final decision (kept while changes are requested).
    const doc = await IdentityDocument.findOne({ where: { userId: user.id }, order: [['id', 'DESC']], transaction })
    if (doc) {
      const final = to === 'verified' || to === 'rejected'
      await doc.update({ status: to, reviewedBy: actor?.id, reviewedAt: now, purgeAfter: final ? new Date(now.getTime() + days('ID_RETENTION_DAYS', 30) * DAY) : null }, { transaction })
    }
    await Verification.create({ subjectType: user.role, subjectId: String(user.id), status: to, checklist, decisionNote: note.trim() || null, requestedChanges, decidedBy: actor?.id, decidedAt: now }, { transaction })
    await notify(user.id, USER_NOTE[to], { meta: requestedChanges ? { fields: requestedChanges } : null }, { transaction })
  }
  await audit(actor?.id ?? user.id, `verification.${to}`, 'user', user.id, { from, ...(note && { note }), ...(requestedChanges && { requestedChanges }) }, { transaction })
  return user
}

/** Latest admin decision on a subject: { status, note, requestedChanges, at } or null. */
export async function latestDecision(subjectType, subjectId) {
  const v = await Verification.findOne({ where: { subjectType, subjectId: String(subjectId) }, order: [['id', 'DESC']] })
  return v && { status: v.status, note: v.decisionNote, requestedChanges: v.requestedChanges || [], at: v.decidedAt }
}
