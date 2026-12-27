// The Circle (Phase 3): big investors ask to join, the principal admin approves (10 new members per quarter),
// then the member pays 650 TND per year to activate. Rules live in services/cercleRules.js.
import { Op } from 'sequelize'
import { CercleMembership, Investment, User } from '../models/index.js'
import { ApiError } from '../middlewares/index.js'
import { CERCLE } from '../services/pricing.js'
import { approvedThisQuarter, canApproveThisQuarter, joinRequirement, membershipActive } from '../services/cercleRules.js'
import { audit } from '../services/record.js'

/** Total confirmed investments (TND) of one investor: the Circle opens from 50 000 TND. */
const confirmedTotal = async (userId) =>
  Number(await Investment.sum('amount', { where: { investorId: userId, confirmedByOwner: true, confirmedByInvestor: true, status: { [Op.ne]: 'cancelled' } } })) || 0

const statusView = (m, now) => {
  if (!m) return null
  const active = membershipActive(m, now)
  return {
    status: active ? 'active' : m.status, active,
    expiresAt: m.expiresAt, decidedAt: m.decidedAt, note: m.decisionNote,
    canPay: m.status === 'approved' || (m.status === 'active' && !active), // pay to activate, or to renew after the year
    canRequest: ['rejected'].includes(m.status),
  }
}

/** GET /me/cercle — the investor's Circle state, eligibility and the values in force. */
export async function mine(req, res) {
  const now = new Date()
  const m = await CercleMembership.findOne({ where: { userId: req.user.id } })
  const total = await confirmedTotal(req.user.id)
  res.json({
    membership: statusView(m, now),
    // Why the investor cannot ask yet (null when a request is already open, active or approved).
    eligible: m ? null : joinRequirement({ user: req.user, totalInvested: total }),
    values: {
      contributionTnd: CERCLE.contributionMillimes / 1000, envergureMinTnd: CERCLE.envergureMinTnd, minTicketEnvergure: CERCLE.minTicketEnvergure,
      othersSharePct: CERCLE.othersSharePct, othersMinTicket: CERCLE.othersMinTicket, earlyAccessHours: CERCLE.earlyAccessHours, newPerQuarter: CERCLE.newPerQuarter,
      minTotalInvestedTnd: CERCLE.minTotalInvestedTnd,
    },
  })
}

/** POST /me/cercle/request — ask to join (or ask again after a refusal). */
export async function request(req, res) {
  if (req.user.role !== 'investor') throw new ApiError(403, 'FORBIDDEN')
  const now = new Date()
  const m = await CercleMembership.findOne({ where: { userId: req.user.id } })
  if (m && membershipActive(m, now)) throw new ApiError(409, 'CERCLE_ACTIVE')
  if (m && ['pending', 'approved'].includes(m.status)) throw new ApiError(409, 'CERCLE_ALREADY')
  if (m && m.status === 'active') throw new ApiError(409, 'CERCLE_ACTIVE') // expired: pay to renew, no new request needed
  const total = await confirmedTotal(req.user.id)
  const reqs = joinRequirement({ user: req.user, totalInvested: total })
  if (!reqs.ok) throw new ApiError(403, 'CERCLE_REQUIREMENTS', { reason: reqs.reason, ...(reqs.min ? { min: reqs.min, current: reqs.current } : {}) })
  const row = m || (await CercleMembership.create({ userId: req.user.id, status: 'pending' }))
  if (m) await m.update({ status: 'pending', decisionNote: null, decidedBy: null, decidedAt: null })
  await audit(req.user.id, 'cercle.requested', 'cercle_membership', row.id)
  res.status(201).json({ membership: statusView(row, now) })
}

/** GET /admin/cercle — applications and members, with the quarter counter (principal admin). */
export async function adminList(_req, res) {
  const now = new Date()
  const rows = await CercleMembership.findAll({ order: [['id', 'DESC']] })
  const users = await User.findAll({ where: { id: rows.map((r) => r.userId) }, attributes: ['id', 'fullName', 'email'], raw: true })
  const userOf = Object.fromEntries(users.map((u) => [u.id, u]))
  const approved = approvedThisQuarter(rows, now)
  res.json({
    quarter: { approved, limit: CERCLE.newPerQuarter, full: !canApproveThisQuarter(approved) },
    members: rows.map((m) => ({
      id: m.id, userId: m.userId, name: userOf[m.userId]?.fullName || '—', email: userOf[m.userId]?.email || '—',
      status: membershipActive(m, now) ? 'active' : m.status, active: membershipActive(m, now),
      requestedAt: m.createdAt, decidedAt: m.decidedAt, expiresAt: m.expiresAt, note: m.decisionNote,
    })),
  })
}

/** PATCH /admin/cercle/:id { status: 'approved' | 'rejected', note? } — approve (10 per quarter) or refuse. */
export async function adminDecide(req, res) {
  const now = new Date()
  const m = await CercleMembership.findByPk(req.params.id)
  if (!m) throw new ApiError(404, 'NOT_FOUND')
  if (m.status !== 'pending') throw new ApiError(409, 'INVALID_TRANSITION')
  const status = req.body.status
  if (status === 'approved' && !canApproveThisQuarter(approvedThisQuarter(await CercleMembership.findAll({ raw: true }), now))) {
    throw new ApiError(409, 'CERCLE_FULL', { limit: CERCLE.newPerQuarter })
  }
  const note = req.body.note || null
  await m.update({ status, decidedBy: req.user.id, decidedAt: now, decisionNote: note })
  await audit(req.user.id, status === 'approved' ? 'cercle.approved' : 'cercle.rejected', 'cercle_membership', m.id, { note })
  res.json({ ok: true })
}
