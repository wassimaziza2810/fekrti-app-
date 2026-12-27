// The Circle data the investment rules need: is this investor an active member, and how much Circle money a
// large project already holds (for the 20 % share kept for other investors).
import { Op } from 'sequelize'
import { CercleMembership, Investment } from '../models/index.js'
import { membershipActive } from './cercleRules.js'

export async function cercleContext(userId, projectId, now = new Date()) {
  const membership = await CercleMembership.findOne({ where: { userId } })
  const member = membershipActive(membership, now)
  if (!projectId) return { member, membership, cercleRaised: 0 }
  const activeIds = (await CercleMembership.findAll({ where: { status: 'active', expiresAt: { [Op.gt]: now } }, attributes: ['userId'], raw: true })).map((m) => m.userId)
  const cercleRaised = activeIds.length
    ? Number(await Investment.sum('amount', { where: { projectId, investorId: { [Op.in]: activeIds }, status: { [Op.ne]: 'cancelled' } } })) || 0
    : 0
  return { member, membership, cercleRaised }
}
