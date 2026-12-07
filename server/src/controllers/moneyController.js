// Admin money screen (§9): reserved funds per project, releases waiting, refunds to settle, revenue by month
// and type, and the cards (brand + first 2 + last 4 + status — never the full number, §8).
import { Op } from 'sequelize'
import { Investment, Payment, PaymentCard, Project, User } from '../models/index.js'
import { cardStatus, monthlyRevenue, releaseStage } from '../services/money.js'

const HELD = ['reserved', 'released_1', 'released_2']
const DAY = 86400000
const HOUR = 3600000

export async function money(_req, res) {
  const now = new Date()
  const [projects, investments, refunds, payments, cards, users] = await Promise.all([
    Project.findAll({ attributes: ['id', 'name', 'amountNeeded', 'fundingDeadline', 'commissionPct'], raw: true }),
    Investment.findAll({ where: { status: { [Op.in]: [...HELD, 'disputed', 'cancelled', 'refunded'] } }, attributes: ['id', 'projectId', 'investorId', 'amount', 'status', 'firstReleaseAt', 'secondReleaseAt', 'confirmedByOwner', 'confirmedByInvestor'], raw: true }),
    Payment.findAll({ where: { status: 'refund_due' }, attributes: ['id', 'projectId', 'userId', 'amount', 'createdAt'], order: [['id', 'DESC']], raw: true }),
    Payment.findAll({ where: { purpose: ['plan', 'projectFee'], status: ['success', 'partially_refunded'] }, attributes: ['purpose', 'amount', 'status', 'createdAt'], raw: true }),
    PaymentCard.findAll({ attributes: ['id', 'userId', 'brand', 'first2', 'last4', 'expiryMonth', 'expiryYear', 'isDefault'], order: [['id', 'DESC']], raw: true }),
    User.findAll({ attributes: ['id', 'fullName'], raw: true }),
  ])
  const nameOf = Object.fromEntries(users.map((u) => [u.id, u.fullName]))
  const projectOf = Object.fromEntries(projects.map((p) => [p.id, p]))

  // What each project actually holds: both sides confirmed, money still in (or released from) the reserve.
  const raised = {}
  for (const i of investments) {
    if (!HELD.includes(i.status) || !i.confirmedByOwner || !i.confirmedByInvestor) continue
    raised[i.projectId] = (raised[i.projectId] || 0) + (Number(i.amount) || 0)
  }

  const byProject = {}
  for (const i of investments.filter((x) => x.status === 'reserved')) {
    const p = projectOf[i.projectId] || {}
    const row = byProject[i.projectId] || (byProject[i.projectId] = { projectId: i.projectId, name: p.name || i.projectId, objective: Number(p.amountNeeded) || 0, deadline: p.fundingDeadline || null, reserved: 0, investors: new Set() })
    row.reserved += Number(i.amount) || 0
    row.investors.add(i.investorId)
  }
  const reserved = Object.values(byProject).map((r) => ({
    projectId: r.projectId,
    name: r.name,
    objective: r.objective,
    reserved: r.reserved,
    investors: r.investors.size,
    deadline: r.deadline,
    pct: r.objective ? Math.min(100, Math.round((r.reserved / r.objective) * 100)) : 0,
    daysLeft: r.deadline ? Math.ceil((new Date(r.deadline).getTime() - now.getTime()) / DAY) : null,
    funded: r.objective > 0 && (raised[r.projectId] || 0) >= r.objective,
  }))

  // Releases: tickets that really went through the two-step release (a first release exists), a dispute, or money
  // held on a project that reached its objective. Seeded historical tickets (released_2 without a first release)
  // predate §8 and are not releases waiting for anything.
  const fundedIds = new Set(reserved.filter((r) => r.funded).map((r) => r.projectId))
  const releases = investments
    .filter((i) => i.status === 'disputed' || i.firstReleaseAt || (i.status === 'reserved' && fundedIds.has(i.projectId)))
    .map((i) => {
      const stage = releaseStage(i, now)
      const left = stage.endsAt ? Math.max(0, new Date(stage.endsAt).getTime() - now.getTime()) : null
      return {
        investmentId: i.id,
        projectId: i.projectId,
        projectName: projectOf[i.projectId]?.name || i.projectId,
        investorName: nameOf[i.investorId] || '—',
        amount: Number(i.amount) || 0,
        status: i.status,
        firstReleaseAt: i.firstReleaseAt,
        secondReleaseAt: i.secondReleaseAt,
        commissionPct: projectOf[i.projectId]?.commissionPct ?? null,
        stage: stage.stage,
        endsAt: stage.endsAt,
        hoursLeft: left == null ? null : Math.ceil(left / HOUR),
        daysLeft: left == null ? null : Math.ceil(left / DAY),
      }
    })
    .sort((a, b) => (a.endsAt || '').localeCompare(b.endsAt || ''))

  const refundRows = refunds.map((x) => ({ id: x.id, projectName: projectOf[x.projectId]?.name || x.projectId, userName: nameOf[x.userId] || '—', amount: Number(x.amount) || 0, createdAt: x.createdAt }))

  res.json({
    generatedAt: now.toISOString(),
    reserved,
    releases,
    refunds: { due: refundRows.length, total: refundRows.reduce((sum, r) => sum + r.amount, 0), rows: refundRows },
    revenue: monthlyRevenue(payments, projects, 12, now),
    cards: cards.map((c) => ({
      id: c.id,
      userName: nameOf[c.userId] || '—',
      brand: c.brand,
      first2: c.first2 || null,
      last4: c.last4,
      expiry: c.expiryMonth && c.expiryYear ? `${String(c.expiryMonth).padStart(2, '0')}/${String(c.expiryYear).slice(-2)}` : null,
      isDefault: c.isDefault,
      status: cardStatus(c, now),
    })),
  })
}
