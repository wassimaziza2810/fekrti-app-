// "My data": export everything about me (never the ID files), and delete my account (brief v3 §9).
import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import { Op } from 'sequelize'
import { ApiError } from '../middlewares/index.js'
import { sequelize, User, Project, Company, InvestorProfile, IdentityDocument, Interest, Conversation, Message, Rating, Like, Report, Notification, Investment, Payment } from '../models/index.js'
import { storage } from '../services/storage.js'
import { audit, notify } from '../services/record.js'

const DAY = 86400000
const plain = (rows) => rows.map((r) => (r.get ? r.get({ plain: true }) : r))

/** GET /me/export -> JSON download. ID documents appear only as their review status (no files, no storage keys). */
export async function exportMine(req, res) {
  const id = req.user.id
  const [projects, companies, profile, identity, interests, conversations, ratings, likes, reports, notifications, investments, payments] = await Promise.all([
    Project.findAll({ where: { ownerId: id } }),
    Company.findAll({ where: { ownerUserId: id } }),
    InvestorProfile.findByPk(id),
    IdentityDocument.findAll({ where: { userId: id }, attributes: ['type', 'status', 'createdAt', 'reviewedAt'] }),
    Interest.findAll({ where: { [Op.or]: [{ investorId: id }, { '$project.ownerId$': id }] }, include: [{ model: Project, as: 'project', attributes: [] }] }),
    Conversation.findAll({ where: { [Op.or]: [{ investorId: id }, { ownerId: id }] }, include: [{ model: Message, as: 'messages', attributes: ['from', 'text', 'createdAt'] }] }),
    Rating.findAll({ where: { investorId: id } }),
    Like.findAll({ where: { userId: id }, attributes: ['projectId', 'createdAt'] }),
    Report.findAll({ where: { reporterId: id }, attributes: ['projectId', 'reason', 'details', 'status', 'createdAt'] }),
    Notification.findAll({ where: { userId: id }, attributes: ['type', 'projectId', 'actor', 'readAt', 'createdAt'] }),
    Investment.findAll({ where: { investorId: id } }),
    Payment.findAll({ where: { userId: id }, attributes: ['id', 'purpose', 'amount', 'currency', 'status', 'plan', 'projectId', 'createdAt'] }),
  ])
  const data = {
    exportedAt: new Date().toISOString(),
    account: req.user.toJSON(),
    identityChecks: plain(identity), // review status only: the ID files themselves are never exported
    investorProfile: profile?.get({ plain: true }) || null,
    companies: plain(companies),
    projects: plain(projects).map(({ logoKey, ...p }) => p),
    interests: plain(interests),
    conversations: plain(conversations),
    ratings: plain(ratings),
    likes: plain(likes),
    reports: plain(reports),
    notifications: plain(notifications),
    investments: plain(investments),
    payments: plain(payments), // amounts in millimes
  }
  await audit(id, 'account.exported', 'user', id)
  res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="fekrti-my-data-${id}.json"`, 'Cache-Control': 'no-store' })
  res.send(JSON.stringify(data, null, 2))
}

/**
 * DELETE /me { confirmEmail }: soft delete now, anonymize after 30 days. ID files are deleted at once, projects are
 * unpublished, open conversations closed with a notice to the other side. Payments and the audit log stay (accounting),
 * anonymized with the account. The admin account cannot be deleted.
 */
export async function deleteMine(req, res) {
  const me = req.user
  if (me.role === 'admin') throw new ApiError(403, 'ADMIN_UNDELETABLE')
  if (String(req.body.confirmEmail || '').trim().toLowerCase() !== me.email.toLowerCase()) throw new ApiError(422, 'VALIDATION_ERROR', { confirmEmail: 'confirmEmail' })
  const now = new Date()
  const docs = await IdentityDocument.findAll({ where: { userId: me.id } })
  // Read the storage keys BEFORE the rows are cleared: after files = null the instances no longer list them.
  const files = docs.flatMap((d) => Object.values(d.files || {}))
  await sequelize.transaction(async (transaction) => {
    await me.update({ deletedAt: now, anonymizeAfter: new Date(now.getTime() + 30 * DAY), isVerified: false }, { transaction })
    await Project.update({ status: 'withdrawn' }, { where: { ownerId: me.id, status: { [Op.ne]: 'withdrawn' } }, transaction })
    const open = await Conversation.findAll({ where: { [Op.or]: [{ ownerId: me.id }, { investorId: me.id }], closedAt: null }, transaction })
    for (const c of open) {
      await c.update({ closedAt: now }, { transaction })
      await notify(c.ownerId === me.id ? c.investorId : c.ownerId, 'conversationClosed', { projectId: c.projectId, actor: me.fullName }, { transaction })
    }
    for (const d of docs) await d.update({ files: null }, { transaction })
    await audit(me.id, 'account.deleted', 'user', me.id, { projects: 'withdrawn', conversationsClosed: open.length }, { transaction })
  })
  for (const key of files) await storage.remove('private', key)
  res.json({ ok: true })
}

/** Daily job: 30 days after deletion, personal data is replaced; payments and audit rows keep only the anonymous id. */
export async function anonymizeDeleted(now = new Date()) {
  const users = await User.findAll({ where: { anonymizeAfter: { [Op.lte]: now }, email: { [Op.notLike]: 'deleted-%@fekrti.invalid' } } })
  for (const u of users) {
    await u.update({ fullName: 'Deleted user', email: `deleted-${u.id}@fekrti.invalid`, phone: null, avatarUrl: null, governorate: null, heardFrom: null, passwordHash: await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10) })
    await InvestorProfile.update({ organization: null, bio: null, title: null }, { where: { userId: u.id } })
    await IdentityDocument.update({ documentNumber: null, fullNameOnId: null, birthDate: null, expiryDate: null }, { where: { userId: u.id } })
    await audit(null, 'account.anonymized', 'user', u.id)
  }
  return users.length
}
