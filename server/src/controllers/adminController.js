import { Op } from 'sequelize'
import User from '../models/User.js'
import { ApiError } from '../middlewares/index.js'
import { moveUser } from '../services/workflow.js'
import { createResetLink } from '../services/passwordReset.js'

export async function listUsers(req, res) {
  const { role, q } = req.query
  const where = {}
  if (role) where.role = role
  const like = `%${String(q || '').replace(/[\\%_]/g, (c) => '\\' + c)}%` // escape LIKE wildcards
  if (q) where[Op.or] = [{ fullName: { [Op.like]: like } }, { email: { [Op.like]: like } }]
  // shortcut: no pagination, fine for hundreds of users; add limit/offset when the list grows.
  res.json({ users: await User.findAll({ where, order: [['createdAt', 'DESC']] }) })
}

export async function getUser(req, res) {
  const user = await User.findByPk(req.params.id)
  if (!user) throw new ApiError(404, 'NOT_FOUND')
  res.json({ user })
}

/** Admin: one-time password reset link for a user (no mail service; the admin gives the link by hand). */
export async function passwordResetLink(req, res) {
  const user = await User.findByPk(req.params.id)
  if (!user || user.deletedAt) throw new ApiError(404, 'NOT_FOUND')
  res.status(201).json(await createResetLink(user, req.user.id))
}

export async function verifyUser(req, res) {
  const user = await User.findByPk(req.params.id)
  if (!user) throw new ApiError(404, 'NOT_FOUND')
  if (user.role === 'admin') throw new ApiError(409, 'INVALID_TRANSITION')
  // Quick toggle from the users list; the Verification Room uses /verification with a checklist.
  const to = req.body.isVerified === false ? 'rejected' : 'verified'
  if (to === (user.verificationStatus === 'verified' ? 'verified' : 'none')) return res.json({ user }) // already verified: nothing to do
  if (to === 'verified' && user.verificationStatus !== 'pending') await moveUser(user, 'pending', { actor: req.user })
  await moveUser(user, to, { actor: req.user, note: to === 'rejected' ? 'Verification revoked' : '' })
  res.json({ user })
}

/** Admin decision on an owner/investor: verified | changes_requested (flagged ID fields) | rejected (reason required). */
export async function decideUser(req, res) {
  const user = await User.findByPk(req.params.id)
  if (!user || user.role === 'admin') throw new ApiError(404, 'NOT_FOUND')
  await moveUser(user, req.body.status, { actor: req.user, note: req.body.note || '', requestedChanges: req.body.requestedChanges || null })
  res.json({ user })
}
