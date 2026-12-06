// Interests, conversations, notifications and the investor directory.
import { Op } from 'sequelize'
import { ApiError } from '../middlewares/index.js'
import { sequelize, Project, User, Interest, Conversation, Message, Notification, InvestorProfile } from '../models/index.js'
import { investorView, investorInclude, projectsById } from '../services/views.js'
import { investorLimits } from '../services/pricing.js'
import { notify, track } from '../services/record.js'

const text = (v) => (typeof v === 'string' ? { fr: v, en: v, ar: v } : v)
const investorUser = { model: User, as: 'investor', attributes: ['id', 'fullName', 'governorate', 'isVerified', 'createdAt'], include: [investorInclude] }

// ---- investors (public directory) ----
export async function investors(req, res) {
  const limit = Math.min(Number(req.query.limit) || 50, 100)
  const rows = await User.findAll({ where: { role: 'investor', deletedAt: null }, include: [{ ...investorInclude, required: true }], order: [[{ model: InvestorProfile, as: 'investorProfile' }, 'fameScore', 'DESC']], limit })
  res.json({ investors: rows.map(investorView) })
}
export async function investor(req, res) {
  const u = await User.findOne({ where: { id: req.params.id, role: 'investor' }, include: [investorInclude] })
  if (!u) throw new ApiError(404, 'NOT_FOUND')
  res.json({ investor: investorView(u) })
}

// ---- interests ----
async function interestsFor(user, where = {}) {
  const scope = user.role === 'owner' ? { '$project.ownerId$': user.id } : user.role === 'investor' ? { investorId: user.id } : {}
  const rows = await Interest.findAll({ where: { ...scope, ...where }, include: [investorUser, { model: Project, as: 'project', attributes: ['id', 'ownerId'] }], order: [['createdAt', 'DESC']] })
  const map = await projectsById(rows.map((r) => r.projectId), user)
  return rows.map((i) => ({ id: i.id, projectId: i.projectId, investorId: i.investorId, investor: investorView(i.investor), project: map[i.projectId] || null, message: i.message, at: i.createdAt, status: i.status }))
}

export const listInterests = async (req, res) => res.json({ interests: await interestsFor(req.user) })

export async function expressInterest(req, res) {
  const { projectId, message = '' } = req.body
  const project = await Project.findByPk(projectId)
  if (!project || project.status !== 'approved') throw new ApiError(404, 'NOT_FOUND')
  // The investor's plan caps how many projects they can reach: a declined interest does not use a slot.
  const already = await Interest.findOne({ where: { projectId, investorId: req.user.id } })
  if (!already) {
    const plan = investorLimits(req.user)
    const used = await Interest.count({ where: { investorId: req.user.id, status: { [Op.ne]: 'declined' } } })
    if (used >= plan.maxProjects) throw new ApiError(403, 'PLAN_LIMIT', { limit: plan.maxProjects, used, plan: plan.id })
  }
  const [interest, created] = await Interest.findOrCreate({ where: { projectId, investorId: req.user.id }, defaults: { message: text(message), status: 'pending' } })
  const renewed = !created && interest.status === 'declined' // a declined investor may ask again
  if (renewed) await interest.update({ message: text(message), status: 'pending' })
  if (created || renewed) {
    await notify(project.ownerId, 'interestReceived', { projectId, actor: req.user.fullName })
    track('interest_sent', req.user.id, { sector: project.sector })
  }
  const [view] = await interestsFor(req.user, { id: interest.id })
  res.status(created ? 201 : 200).json({ interest: view })
}

/** Owner accepts (opens a conversation, unlocks documents) or declines. */
export async function respondInterest(req, res) {
  const interest = await Interest.findByPk(req.params.id, { include: [{ model: Project, as: 'project' }] })
  if (!interest) throw new ApiError(404, 'NOT_FOUND')
  if (interest.project.ownerId !== req.user.id) throw new ApiError(403, 'FORBIDDEN')
  const accept = Boolean(req.body.accept)
  let conversationId = null
  await sequelize.transaction(async (transaction) => {
    await interest.update({ status: accept ? 'accepted' : 'declined' }, { transaction })
    if (accept) {
      const [conv] = await Conversation.findOrCreate({ where: { projectId: interest.projectId, investorId: interest.investorId }, defaults: { ownerId: req.user.id }, transaction })
      conversationId = String(conv.id)
    }
    await notify(interest.investorId, accept ? 'interestAccepted' : 'interestDeclined', { projectId: interest.projectId, actor: req.user.fullName }, { transaction })
  })
  if (accept) track('interest_accepted', req.user.id, { sector: interest.project.sector })
  res.json({ conversationId })
}

// ---- conversations ----
const side = (user) => (user.role === 'owner' ? 'owner' : 'investor')

async function conversationsFor(user, where = {}) {
  const mine = user.role === 'owner' ? { ownerId: user.id } : { investorId: user.id }
  const rows = await Conversation.findAll({
    where: { ...mine, ...where },
    include: [investorUser, { model: User, as: 'owner', attributes: ['id', 'fullName', 'email'] }, { model: Message, as: 'messages' }],
    order: [[{ model: Message, as: 'messages' }, 'createdAt', 'ASC']],
  })
  const map = await projectsById(rows.map((r) => r.projectId), user)
  const me = side(user)
  return rows
    .map((c) => {
      const readAt = new Date((me === 'owner' ? c.ownerReadAt : c.investorReadAt) || 0)
      const messages = c.messages.map((m) => ({ from: m.from, text: m.text, at: m.createdAt }))
      return {
        id: String(c.id), projectId: c.projectId, project: map[c.projectId] || null, investorId: c.investorId, investor: investorView(c.investor), // id is a string: it is compared with the :id route param
        ownerName: c.owner?.fullName, ownerEmail: me === 'owner' ? c.owner?.email : null, closedAt: c.closedAt,
        messages, last: messages.at(-1), unread: messages.filter((m) => m.from !== me && new Date(m.at) > readAt).length,
      }
    })
    .sort((a, b) => new Date(b.last?.at || 0) - new Date(a.last?.at || 0))
}

export const listConversations = async (req, res) => res.json({ conversations: await conversationsFor(req.user) })

export async function getConversation(req, res) {
  const [conv] = await conversationsFor(req.user, { id: req.params.id })
  if (!conv) throw new ApiError(404, 'NOT_FOUND')
  await Conversation.update({ [side(req.user) === 'owner' ? 'ownerReadAt' : 'investorReadAt']: new Date() }, { where: { id: conv.id } })
  res.json({ conversation: { ...conv, unread: 0 } })
}

// ponytail: no real-time; the other side sees a new message on its next read. Swap for websockets later.
export async function sendMessage(req, res) {
  const mine = req.user.role === 'owner' ? { ownerId: req.user.id } : { investorId: req.user.id }
  const conv = await Conversation.findOne({ where: { id: req.params.id, ...mine } })
  if (!conv) throw new ApiError(404, 'NOT_FOUND')
  if (conv.closedAt) throw new ApiError(409, 'CONVERSATION_CLOSED')
  const m = await Message.create({ conversationId: conv.id, from: side(req.user), text: req.body.text })
  await conv.update({ [side(req.user) === 'owner' ? 'ownerReadAt' : 'investorReadAt']: new Date() })
  res.status(201).json({ message: { from: m.from, text: m.text, at: m.createdAt } })
}

// ---- notifications ----
export async function notifications(req, res) {
  const rows = await Notification.findAll({ where: { userId: req.user.id }, order: [['createdAt', 'DESC']], limit: 100, raw: true })
  const map = await projectsById(rows.map((r) => r.projectId), req.user)
  res.json({ notifications: rows.map((n) => ({ id: n.id, type: n.type, projectId: n.projectId, project: map[n.projectId] || null, actor: n.actor, stars: n.stars, meta: n.meta, at: n.createdAt, unread: !n.readAt })) })
}
export async function readAllNotifications(req, res) {
  await Notification.update({ readAt: new Date() }, { where: { userId: req.user.id, readAt: { [Op.is]: null } } })
  res.json({ ok: true })
}
