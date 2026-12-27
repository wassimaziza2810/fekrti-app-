// Investments are paid by card (§8): the limits are checked, then the money is held as "reserved".
import { ApiError } from '../middlewares/index.js'
import { Interest, Investment, Payment, PaymentCard, Project } from '../models/index.js'
import { checkInvestment, investmentStats } from '../services/investmentRules.js'
import { cercleContext } from '../services/cercle.js'
import { canRetract, canDispute } from '../services/investmentWindows.js'
import { refundInvestment } from '../services/investmentPayments.js'
import { audit } from '../services/record.js'

export const cardView = (c) => ({ id: c.id, brand: c.brand, first2: c.first2, last4: c.last4, expiryMonth: c.expiryMonth, expiryYear: c.expiryYear, isDefault: c.isDefault })

/** POST /investments { projectId, amount }: every rule of §1 runs before the card is ever charged. */
export async function start(req, res) {
  // §5: the investor must read and accept the "you can lose your money" warning before every investment.
  if (req.body.riskAccepted !== true) throw new ApiError(422, 'RISK_NOT_ACCEPTED', { riskAccepted: 'required' })
  const project = await Project.findByPk(req.body.projectId)
  if (!project) throw new ApiError(404, 'NOT_FOUND')
  // Funding opens only once the owner accepted this investor's interest (§1/§8).
  const accepted = await Interest.findOne({ where: { projectId: project.id, investorId: req.user.id, status: 'accepted' } })
  if (!accepted) throw new ApiError(403, 'INTEREST_NOT_ACCEPTED')
  // The form sends dinars: the rules work in dinars, the payment row keeps millimes.
  const amountTnd = Number(req.body.amount)
  if (!Number.isFinite(amountTnd) || amountTnd <= 0) throw new ApiError(422, 'VALIDATION_ERROR', { amount: 'amount' })
  const stats = await investmentStats(req.user.id, project.id)
  const cercle = await cercleContext(req.user.id, project.id)
  const check = checkInvestment({ user: req.user, project, amount: amountTnd, stats, cercle })
  if (!check.ok) throw new ApiError(403, check.code, check.fields)
  const amount = Math.round(amountTnd * 1000)
  const payment = await Payment.create({ userId: req.user.id, purpose: 'investment', amount, projectId: project.id, status: 'pending' })
  await audit(req.user.id, 'investment.started', 'payment', payment.id, { projectId: project.id, amount })
  res.status(201).json({
    payment: { id: payment.id, purpose: payment.purpose, amount: payment.amount, currency: payment.currency, status: payment.status, projectId: payment.projectId },
    link: `/payments/checkout?pid=${payment.id}`,
  })
}

/** DELETE /investments/:id — 48 h retraction while the money is only reserved. */
export async function retract(req, res) {
  const inv = await Investment.findByPk(req.params.id)
  if (!inv || inv.investorId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  if (!canRetract(inv)) throw new ApiError(409, 'RETRACTION_CLOSED', { hours: 48 })
  await refundInvestment(inv, { status: 'cancelled', reason: 'retracted' })
  res.json({ investment: { id: inv.id, status: 'cancelled' } })
}

/** POST /investments/:id/dispute { reason } — 72 h window once the first half is released. */
export async function dispute(req, res) {
  const inv = await Investment.findByPk(req.params.id)
  if (!inv || inv.investorId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  if (!canDispute(inv)) throw new ApiError(409, 'CONTEST_CLOSED', { hours: 72 })
  await inv.update({ status: 'disputed', disputeOpenedAt: new Date(), disputeReason: req.body.reason })
  await audit(req.user.id, 'investment.disputed', 'investment', inv.id, { reason: req.body.reason })
  res.json({ investment: { id: inv.id, status: 'disputed' } })
}

/** GET /me/cards — the saved cards (brand + last 4 only, never the number or the CVC). */
export async function myCards(req, res) {
  const rows = await PaymentCard.findAll({ where: { userId: req.user.id }, order: [['isDefault', 'DESC'], ['id', 'DESC']] })
  res.json({ cards: rows.map(cardView) })
}
