simport bcrypt from 'bcrypt'
import User from '../models/User.js'
import { ApiError } from '../middlewares/index.js'

const EDITABLE = ['fullName', 'phone', 'governorate', 'preferredLanguage', 'avatarUrl']

export async function updateMe(req, res) {
  const patch = Object.fromEntries(EDITABLE.filter((k) => k in req.body).map((k) => [k, req.body[k]]))
  // The plan changes only after a successful payment (POST /api/payments), never through this route.
  if (req.body.acceptRules === true && !req.user.acceptedRulesAt) patch.acceptedRulesAt = new Date()
  await req.user.update(patch)
  res.json({ user: req.user })
}

export async function changePassword(req, res) {
  const user = await User.findByPk(req.user.id)
  if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw new ApiError(400, 'WRONG_PASSWORD')
  await user.update({ passwordHash: await bcrypt.hash(req.body.newPassword, 12) })
  res.json({ ok: true })
}
