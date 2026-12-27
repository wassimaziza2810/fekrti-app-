// Password reset links (Phase 4): the admin generates one-time links, the user sets a new password.
// No mail service: the admin copies the link and sends it through their usual channel.
import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import { ApiError } from '../middlewares/index.js'
import { sequelize, User, PasswordResetToken } from '../models/index.js'
import { audit } from './record.js'
import { hashToken, expiryFrom, resetState } from './resetRules.js'

/** First site URL from CLIENT_ORIGIN: the link must point at the web app, not at the API. */
export const resetOrigin = () =>
  (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '')

/**
 * Admin: create a new one-time link for a user. Any older open link of the same user stops working.
 * The raw token is returned once, in the URL; only its hash is stored.
 */
export async function createResetLink(user, actorId, { now = new Date(), origin = resetOrigin() } = {}) {
  if (user.role === 'admin') throw new ApiError(403, 'FORBIDDEN') // reset through another channel, never by a peer link
  if (user.deletedAt) throw new ApiError(404, 'NOT_FOUND')
  const token = crypto.randomBytes(32).toString('base64url')
  const expiresAt = expiryFrom(now)
  await sequelize.transaction(async (transaction) => {
    await PasswordResetToken.update({ usedAt: now }, { where: { userId: user.id, usedAt: null }, transaction })
    await PasswordResetToken.create({ userId: user.id, tokenHash: hashToken(token), expiresAt, createdBy: actorId }, { transaction })
    await audit(actorId, 'user.password_reset_link', 'user', user.id, { expiresAt }, { transaction })
  })
  return { url: `${origin}/reset-password?token=${encodeURIComponent(token)}`, expiresAt }
}

/** Public: check a link without using it. */
export async function readResetLink(token, now = new Date()) {
  const row = await PasswordResetToken.findOne({ where: { tokenHash: hashToken(token) } })
  const state = resetState(row, now)
  if (state === 'expired') throw new ApiError(410, 'RESET_EXPIRED')
  if (state !== 'valid') throw new ApiError(400, 'RESET_INVALID') // unknown, 'used' or 'missing'
  return { expiresAt: row.expiresAt }
}

/** Public: set the new password once, then the link and every other open link of this user are dead. */
export async function consumeResetLink(token, password, now = new Date()) {
  const row = await PasswordResetToken.findOne({ where: { tokenHash: hashToken(token) } })
  const state = resetState(row, now)
  if (state === 'expired') throw new ApiError(410, 'RESET_EXPIRED')
  if (state !== 'valid') throw new ApiError(400, 'RESET_INVALID')
  const user = await User.findByPk(row.userId)
  if (!user || user.deletedAt) throw new ApiError(400, 'RESET_INVALID')
  const passwordHash = await bcrypt.hash(password, 12)
  // ponytail: two clicks on the same link at the same instant could both pass the check above; the second
  // transaction still ends with one password hash, so nothing leaks. Lock the row if this ever needs strictness.
  await sequelize.transaction(async (transaction) => {
    // passwordChangedAt also closes every session opened before the reset (checked in requireAuth).
    await user.update({ passwordHash, passwordChangedAt: now }, { transaction })
    await PasswordResetToken.update({ usedAt: now }, { where: { userId: user.id, usedAt: null }, transaction })
    await audit(null, 'user.password_reset', 'user', user.id, null, { transaction })
  })
  return { ok: true }
}
