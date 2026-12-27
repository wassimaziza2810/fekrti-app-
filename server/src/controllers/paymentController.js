// Payments (plans, fixed launch fee, refunds) with demo cards, and investments (limits from §1).
import { ApiError } from '../middlewares/index.js'
import { sequelize, Payment, PaymentCard, Project, User, Interest, Investment, IdentityDocument, CercleMembership } from '../models/index.js'
import crypto from 'node:crypto'
import { charge } from '../services/cardService.js'
import {
  PLANS, PAID_PLANS, PLAN_PRICES, PLAN_DAYS, projectFee, effectivePlan,
  INVESTOR_PLANS, INVESTOR_PLAN_IDS, investorPlanById, investorLimits,
  FEE_TIERS, DELAYS, RESERVE, MAX_PER_PROJECT_PCT, MIN_INVEST_TND, CERCLE,
  PRO_MIN_CONFIRMED_INVESTMENTS,
} from '../services/pricing.js'
import { checkInvestment, investmentStats } from '../services/investmentRules.js'
import { verifyNow } from '../services/instantVerification.js'
import { moveProject } from '../services/workflow.js'
import { saveProof } from '../services/settlements.js'
import { membershipActive, oneYearFrom } from '../services/cercleRules.js'
import { audit, notify, track } from '../services/record.js'

const view = (p) => ({ id: p.id, purpose: p.purpose, amount: p.amount, currency: p.currency, status: p.status, plan: p.plan, projectId: p.projectId, refundOf: p.refundOf, createdAt: p.createdAt, updatedAt: p.updatedAt })

// The catalog and every rule the client renders: the server is the single source of truth (prices in millimes).
export const pricing = (_req, res) =>
  res.json({
    amountUnit: 'millimes',
    plans: PLANS,
    paidPlans: PAID_PLANS,
    investorPlans: INVESTOR_PLANS,
    feeTiers: FEE_TIERS,
    delays: DELAYS,
    reserve: RESERVE,
    maxPerProjectPct: MAX_PER_PROJECT_PCT,
    minInvest: MIN_INVEST_TND,
    cercle: CERCLE,
    fundingWindowDays: DELAYS.collectionDays,
    planDays: PLAN_DAYS,
    provider: 'demo-card',
  })

const confirmedInvestments = (investorId, options) =>
  Investment.count({ where: { investorId, confirmedByOwner: true, confirmedByInvestor: true }, ...options })

/** Start a checkout. The amount is always computed here, never taken from the client. */
export async function create(req, res) {
  const { purpose, plan, projectId } = req.body
  const me = req.user
  let amount
  let project = null
  if (purpose === 'plan') {
    // Owners and investors both buy a monthly plan, from their own catalog.
    const ids = me.role === 'investor' ? INVESTOR_PLAN_IDS : me.role === 'owner' ? PAID_PLANS : []
    if (!ids.includes(plan)) throw new ApiError(422, 'VALIDATION_ERROR', { plan: 'plan' })
    amount = me.role === 'investor' ? investorPlanById(plan).price : PLAN_PRICES[plan]
    // The investor plan "Pro" needs a verified profile and 3 confirmed investments (§1).
    if (me.role === 'investor' && plan === 'proplus') {
      const confirmed = await confirmedInvestments(me.id)
      if (!me.isVerified || confirmed < PRO_MIN_CONFIRMED_INVESTMENTS) {
        throw new ApiError(403, 'PLAN_REQUIREMENTS', { verified: me.isVerified, investments: confirmed, min: PRO_MIN_CONFIRMED_INVESTMENTS })
      }
    }
  } else if (purpose === 'verification') {
    // Paid instant verification (Pro): the investor must already have an identity waiting for review.
    if (me.role !== 'investor') throw new ApiError(403, 'FORBIDDEN')
    const plan = investorLimits(me)
    if (!plan.instantVerification) throw new ApiError(403, 'PLAN_LIMIT', { plan: plan.id })
    if (!plan.verificationFee) throw new ApiError(409, 'INVALID_TRANSITION')
    if (me.isVerified) throw new ApiError(409, 'ALREADY_VERIFIED')
    const doc = await IdentityDocument.findOne({ where: { userId: me.id }, order: [['id', 'DESC']] })
    if (!doc || doc.status === 'verified') throw new ApiError(409, 'INVALID_TRANSITION')
    amount = plan.verificationFee
  } else if (purpose === 'cercle') {
    // The Circle (Phase 3): 650 TND per year, paid only once the principal admin approved the request
    // (or to renew a membership whose year is over).
    if (me.role !== 'investor') throw new ApiError(403, 'FORBIDDEN')
    const m = await CercleMembership.findOne({ where: { userId: me.id } })
    if (!m || !['approved', 'active'].includes(m.status)) throw new ApiError(403, 'CERCLE_REQUIRED')
    if (membershipActive(m)) throw new ApiError(409, 'CERCLE_ACTIVE')
    amount = CERCLE.contributionMillimes
  } else {
    // Fixed launch fee (§5, §6): only once the project is approved, never before — a refused project costs nothing.
    project = await Project.findByPk(projectId)
    if (!project || project.ownerId !== me.id) throw new ApiError(404, 'NOT_FOUND')
    if (project.status !== 'approved') throw new ApiError(409, 'INVALID_TRANSITION')
    if (project.feePaidAt || project.publishedAt) throw new ApiError(409, 'ALREADY_PAID')
    if (await Payment.findOne({ where: { projectId: project.id, purpose: 'projectFee', status: 'success' } })) throw new ApiError(409, 'ALREADY_PAID')
    amount = projectFee(project.amountNeeded).feeMillimes
  }
  const payment = await Payment.create({ userId: me.id, purpose, amount, status: 'pending', plan: purpose === 'plan' ? plan : null, projectId: project?.id || null })
  await payment.update({ provider: 'demo-card', providerPaymentId: `demo_${crypto.randomBytes(8).toString('hex')}` })
  await audit(me.id, 'payment.created', 'payment', payment.id, { purpose, amount })
  res.status(201).json({ payment: view(payment), link: `/payments/checkout?pid=${payment.id}` })
}

/** Apply a verified result once (row lock + status check), then the effect: plan upgrade, fee paid or project published. */
async function finalize(paymentId, result) {
  return sequelize.transaction(async (transaction) => {
    const p = await Payment.findByPk(paymentId, { transaction, lock: transaction.LOCK.UPDATE })
    if (p.status !== 'pending' || result.state === 'pending') return p
    if (result.state !== 'success' || Number(result.amount) !== p.amount) {
      await p.update({ status: 'failed', rawVerify: result.raw }, { transaction })
      await audit(p.userId, 'payment.failed', 'payment', p.id, { amountSeen: result.amount }, { transaction })
      return p
    }
    await p.update({ status: 'success', rawVerify: result.raw }, { transaction })
    await audit(p.userId, 'payment.success', 'payment', p.id, { purpose: p.purpose, amount: p.amount }, { transaction })
    const user = await User.findByPk(p.userId, { transaction })
    if (p.purpose === 'plan') {
      const from = user.planExpiresAt && new Date(user.planExpiresAt) > new Date() && user.subscriptionPlan === p.plan ? new Date(user.planExpiresAt) : new Date()
      await user.update({ subscriptionPlan: p.plan, planExpiresAt: new Date(from.getTime() + PLAN_DAYS * 86400000) }, { transaction })
      await notify(user.id, 'planChanged', { meta: { plan: p.plan } }, { transaction })
    } else if (p.purpose === 'verification') {
      await verifyNow(user, { transaction })
    } else if (p.purpose === 'projectFee') {
      // The fee is what makes an approved project public: the 90-day collection starts now (§5, §8).
      const project = await Project.findByPk(p.projectId, { transaction })
      if (project && project.status === 'approved' && !project.feePaidAt) {
        // Never take the fee for a project that still cannot go online (§5): the identity check comes first.
        if (!project.identityConfirmedAt) throw new ApiError(409, 'IDENTITY_REQUIRED')
        const now = new Date()
        await project.update({ feePaidAt: now, publishedAt: now, fundingDeadline: new Date(now.getTime() + DELAYS.collectionDays * 86400000) }, { transaction })
        await audit(user.id, 'project.published', 'project', project.id, { fee: p.amount }, { transaction })
      }
    } else if (p.purpose === 'cercle') {
      // The yearly contribution activates the membership (or adds one more year to it).
      const m = await CercleMembership.findOne({ where: { userId: p.userId }, transaction, lock: transaction.LOCK.UPDATE })
      if (m && ['approved', 'active'].includes(m.status)) {
        const now = new Date()
        const from = membershipActive(m, now) ? new Date(m.expiresAt) : now
        const expiresAt = oneYearFrom(from)
        await m.update({ status: 'active', startsAt: m.startsAt && from > now ? m.startsAt : now, expiresAt, paymentId: p.id }, { transaction })
        await audit(user.id, 'cercle.activated', 'cercle_membership', m.id, { expiresAt }, { transaction })
      }
    } else if (p.purpose === 'investment') {
      // §8: the card was charged, the money is held as "reserved" (owner confirmation still needed to count).
      const existing = await Investment.findOne({ where: { paymentId: p.id }, transaction })
      if (!existing) {
        const investment = await Investment.create(
          {
            // Investments are stored in dinars (p.amount is in millimes).
            projectId: p.projectId, investorId: p.userId, amount: Math.round(p.amount / 1000), date: new Date(), status: 'reserved',
            paymentId: p.id, confirmedByInvestor: true, confirmedByOwner: false,
          },
          { transaction },
        )
        await p.update({ investmentId: investment.id }, { transaction })
        await audit(p.userId, 'investment.paid', 'investment', investment.id, { amount: p.amount, projectId: p.projectId }, { transaction })
      }
    }
    return p
  }).then((p) => {
    if (p.status === 'success') track('payment_success', p.userId, { purpose: p.purpose, amount: p.amount })
    if (p.status === 'success' && p.purpose === 'projectFee') track('project_published', p.userId)
    return p
  })
}

/** Payment status for the return page (the effect was already applied when the card was charged). */
export async function verifyOne(req, res) {
  const p = await Payment.findByPk(req.params.id)
  if (!p || p.userId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  res.json({ payment: view(p), user: await User.findByPk(req.user.id) })
}

/**
 * Demo card checkout: test card numbers only (see services/cardService.js). Card data is never stored —
 * only the brand and last 4 digits. The server decides the amount and applies the effect once.
 */
export async function payWithCard(req, res) {
  const p = await Payment.findByPk(req.params.id)
  if (!p || p.userId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  if (p.status !== 'pending') throw new ApiError(409, 'ALREADY_PAID')
  const result = charge(req.body)
  if (!result.ok) throw new ApiError(422, 'VALIDATION_ERROR', result.fields)
  // §8: a working card is kept once (brand + last 4 digits only) so it never has to be typed again.
  if (result.state === 'success') {
    const [mm, yy] = String(req.body.expiry || '').split('/').map((part) => Number(part.trim()))
    const first2 = String(req.body.number || '').replace(/\s|-/g, '').slice(0, 2) || null
    const existing = await PaymentCard.findOne({ where: { userId: p.userId, brand: result.card.brand, last4: result.card.last4 } })
    const card = existing || (await PaymentCard.create({
      userId: p.userId,
      brand: result.card.brand,
      first2,
      last4: result.card.last4,
      expiryMonth: mm || null,
      expiryYear: yy ? 2000 + yy : null,
      isDefault: (await PaymentCard.count({ where: { userId: p.userId } })) === 0,
    }))
    if (!card.first2 && first2) await card.update({ first2 })
    await p.update({ cardId: card.id })
  }
  const done = await finalize(p.id, { state: result.state, amount: p.amount, raw: { card: result.card } })
  res.json({ payment: view(done), user: await User.findByPk(req.user.id) })
}

export async function mine(req, res) {
  const rows = await Payment.findAll({ where: { userId: req.user.id }, order: [['id', 'DESC']] })
  const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId).filter(Boolean) }, attributes: ['id', 'name'], raw: true })
  res.json({ payments: rows.map((r) => ({ ...view(r), projectName: projects.find((x) => x.id === r.projectId)?.name || null })) })
}

// ---- admin: payments and manual 50% refunds ----
export async function adminList(req, res) {
  const where = req.query.status ? { status: req.query.status } : {}
  const rows = await Payment.findAll({ where, order: [['id', 'DESC']], limit: 200, include: [{ model: User, as: 'user', attributes: ['id', 'fullName', 'email'] }] })
  const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId).filter(Boolean) }, attributes: ['id', 'name'], raw: true })
  res.json({ payments: rows.map((r) => ({ ...view(r), providerPaymentId: r.providerPaymentId, user: r.user && { id: r.user.id, name: r.user.fullName, email: r.user.email }, projectName: projects.find((x) => x.id === r.projectId)?.name || null })) })
}

export async function markRefunded(req, res) {
  const proofKey = await saveProof(req.file)
  const reference = String(req.body.reference || '').trim() || null
  await sequelize.transaction(async (transaction) => {
    const refund = await Payment.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE })
    if (!refund || refund.purpose !== 'refund' || refund.status !== 'refund_due') throw new ApiError(409, 'INVALID_TRANSITION')
    await refund.update(
      {
        status: 'refunded', settledAt: new Date(), settlementRef: reference, proofKey: proofKey || refund.proofKey,
        rawVerify: { ...(refund.rawVerify || {}), settledBy: req.user.id, note: req.body.note || null },
      },
      { transaction },
    )
    await Payment.update({ status: 'partially_refunded' }, { where: { id: refund.refundOf }, transaction })
    await audit(req.user.id, 'refund.done', 'payment', refund.id, { amount: refund.amount, reference, proof: !!proofKey, note: req.body.note || null }, { transaction })
    await notify(refund.userId, 'refundDone', { projectId: refund.projectId, meta: { amount: refund.amount } }, { transaction })
  })
  res.json({ ok: true })
}

// ---- investments: recorded by the investor, confirmed by the owner; funding counts only when both confirm ----
const investmentView = (i, projects, users) => ({ id: i.id, projectId: i.projectId, projectName: projects.find((p) => p.id === i.projectId)?.name, investorId: i.investorId, investorName: users.find((u) => u.id === i.investorId)?.fullName, amount: i.amount, date: i.date, confirmedByOwner: i.confirmedByOwner, confirmedByInvestor: i.confirmedByInvestor })

export async function myInvestments(req, res) {
  const where = req.user.role === 'investor' ? { investorId: req.user.id } : { '$project.ownerId$': req.user.id }
  const rows = await Investment.findAll({ where, include: [{ model: Project, as: 'project', attributes: [] }], order: [['date', 'DESC']] })
  const projects = await Project.findAll({ where: { id: rows.map((r) => r.projectId) }, attributes: ['id', 'name'], raw: true })
  const users = await User.findAll({ where: { id: rows.map((r) => r.investorId) }, attributes: ['id', 'fullName'], raw: true })
  res.json({ investments: rows.map((i) => investmentView(i, projects, users)) })
}

export async function recordInvestment(req, res) {
  const { projectId, amount, date } = req.body
  const project = await Project.findByPk(projectId)
  if (!project || project.status !== 'approved') throw new ApiError(404, 'NOT_FOUND')
  const accepted = await Interest.findOne({ where: { projectId, investorId: req.user.id, status: 'accepted' } })
  if (!accepted) throw new ApiError(403, 'INTEREST_NOT_ACCEPTED')
  // §1 limits: minimum 100 DT, plan caps, 3/10/∞ projects, 40 % per project, 30 % reserve for small tickets.
  const stats = await investmentStats(req.user.id, project.id)
  const check = checkInvestment({ user: req.user, project, amount, stats })
  if (!check.ok) throw new ApiError(403, check.code, check.fields)
  const inv = await Investment.create({ projectId, investorId: req.user.id, amount, date, confirmedByInvestor: true, confirmedByOwner: false })
  await audit(req.user.id, 'investment.recorded', 'project', projectId, { investmentId: inv.id, amount })
  await notify(project.ownerId, 'investmentRecorded', { projectId, actor: req.user.fullName, meta: { amount } })
  res.status(201).json({ investment: investmentView(inv, [project], [req.user]) })
}

export async function confirmInvestment(req, res) {
  const inv = await Investment.findByPk(req.params.id)
  const project = inv && (await Project.findByPk(inv.projectId))
  if (!inv || project.ownerId !== req.user.id) throw new ApiError(404, 'NOT_FOUND')
  if (inv.confirmedByOwner) return res.json({ ok: true })
  await inv.update({ confirmedByOwner: true })
  await audit(req.user.id, 'investment.confirmed', 'project', project.id, { investmentId: inv.id, amount: inv.amount })
  await notify(inv.investorId, 'investmentConfirmed', { projectId: project.id, actor: req.user.fullName, meta: { amount: inv.amount } })
  track('investment_confirmed', req.user.id, { sector: project.sector, amount: inv.amount })
  res.json({ ok: true })
}

/** The immutable catalog of fee tiers, served to the owner screens. */
export const feeTiers = () => FEE_TIERS

/** Owner plan commission percentage for a given owner (used by the admin screens later). */
export const commissionPctFor = (owner) => (owner ? effectivePlan(owner) : 'basic') && (owner ? PLANS.find((p) => p.id === effectivePlan(owner))?.commissionPct : PLANS[0].commissionPct)
