// Admin market insights (brief v3 §8). Small aggregates computed in JS: fine for the current volume.
// ponytail: in-memory aggregation over whole tables; move to SQL GROUP BY / a reporting table past ~100k rows.
import { Op } from 'sequelize'
import { User, Project, Interest, Investment, Payment, AuditLog, Report, RneConflict, Rating, IdentityDocument } from '../models/index.js'
import { commissionThisMonth, monthKey, revenueAmount } from '../services/dashboard.js'

const WEEK = 7 * 86400000
const HEARD = ['social', 'friend', 'university', 'event', 'search', 'other']
const count = (list, key) => list.reduce((m, x) => ((m[key(x)] = (m[key(x)] || 0) + 1), m), {})
const ranked = (obj) => Object.entries(obj).map(([id, value]) => ({ id, value })).sort((a, b) => b.value - a.value)
const weekStart = (d) => {
  const x = new Date(d)
  x.setUTCHours(0, 0, 0, 0)
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)) // Monday
  return x.toISOString().slice(0, 10)
}

/** §9 dashboard: the four decision counters, oldest items flagged once they pass 5 calendar days. */
export async function dashboard(_req, res) {
  const now = new Date()
  const month = monthKey(now)
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  const late = new Date(now.getTime() - 5 * 86400000)
  const files = ['submitted', 'in_review']
  const people = { role: ['owner', 'investor'] }
  const [identities, projects, ratings, conflicts, queued, pendingUsers, reservedTotal, reservedProjects, reportsOpen, monthPayments, chargedProjects] = await Promise.all([
    User.count({ where: { ...people, verificationStatus: 'pending' } }),
    Project.count({ where: { status: files } }),
    Rating.count({ where: { status: 'pending' } }),
    RneConflict.count({ where: { status: 'open' } }),
    Project.findAll({ where: { status: files }, attributes: ['id', 'createdAt'], raw: true }),
    User.findAll({ where: { ...people, verificationStatus: 'pending' }, attributes: ['id', 'updatedAt'], raw: true }),
    Investment.sum('amount', { where: { status: 'reserved' } }),
    Investment.count({ where: { status: 'reserved' }, distinct: true, col: 'projectId' }),
    Report.count({ where: { status: 'open' } }),
    Payment.findAll({ where: { status: ['success', 'partially_refunded'], purpose: ['plan', 'projectFee'], createdAt: { [Op.gte]: start, [Op.lt]: end } }, attributes: ['purpose', 'amount', 'status'], raw: true }),
    Project.findAll({ where: { commissionChargedAt: { [Op.gte]: start, [Op.lt]: end } }, attributes: ['commissionMillimes', 'commissionChargedAt'], raw: true }),
  ])
  // The wait starts at the submission, not at the last edit: opening a case moves submitted -> in_review, which
  // would otherwise reset the clock every time an admin looks at the file. Identities wait from the upload.
  // ponytail: the delay is computed in JS over the queue; aggregate in SQL if the queues grow past a few thousand.
  const [submits, docs] = await Promise.all([
    AuditLog.findAll({ where: { action: 'project.submitted', subjectType: 'project', subjectId: queued.map((p) => p.id) }, attributes: ['subjectId', 'at'], order: [['id', 'ASC']], raw: true }),
    IdentityDocument.findAll({ where: { userId: pendingUsers.map((u) => u.id) }, attributes: ['userId', 'updatedAt'], order: [['id', 'ASC']], raw: true }),
  ])
  const submittedAt = {}
  for (const s of submits) submittedAt[s.subjectId] = s.at
  const docSeen = {}
  for (const d of docs) docSeen[d.userId] = d.updatedAt
  const isLate = (date) => new Date(date).getTime() < late.getTime()
  const lateProjects = queued.filter((p) => isLate(submittedAt[p.id] || p.createdAt)).length
  const lateIdentities = pendingUsers.filter((u) => isLate(docSeen[u.id] || u.updatedAt)).length
  const byPurpose = (purpose) => monthPayments.filter((p) => p.purpose === purpose).reduce((sum, p) => sum + revenueAmount(p), 0)
  const plans = byPurpose('plan')
  const fees = byPurpose('projectFee')
  const commissions = commissionThisMonth(chargedProjects, month)
  res.json({
    generatedAt: now.toISOString(),
    month,
    todo: { identities, projects, ratings, conflicts, total: identities + projects + ratings },
    overdue: { projects: lateProjects, identities: lateIdentities, total: lateProjects + lateIdentities },
    reserved: { total: Number(reservedTotal) || 0, projects: reservedProjects },
    revenue: { month, plans, fees, commissions, net: plans + fees + commissions },
    reports: { open: reportsOpen },
  })
}

export async function insights(_req, res) {
  const since = new Date(Date.now() - 12 * WEEK)
  const [users, projects, interests, investments, payments, decisions] = await Promise.all([
    User.findAll({ where: { role: ['owner', 'investor'], deletedAt: null }, attributes: ['role', 'createdAt', 'heardFrom'], raw: true }),
    Project.findAll({ where: { status: { [Op.notIn]: ['draft', 'withdrawn'] } }, attributes: ['id', 'sector', 'governorate', 'status'], raw: true }),
    Interest.findAll({ attributes: ['projectId', 'status'], raw: true }),
    Investment.findAll({ where: { confirmedByOwner: true, confirmedByInvestor: true }, attributes: ['projectId'], raw: true }),
    Payment.findAll({ where: { status: ['success', 'partially_refunded', 'refunded'] }, attributes: ['purpose', 'amount', 'status', 'createdAt'], raw: true }),
    AuditLog.findAll({ where: { action: ['project.submitted', 'project.approved', 'project.changes_requested', 'project.rejected'] }, attributes: ['action', 'subjectId', 'at'], order: [['id', 'ASC']], raw: true }),
  ])

  // 1. Sign-ups per week (last 12 weeks) by role
  const weeks = Array.from({ length: 12 }, (_, i) => weekStart(Date.now() - (11 - i) * WEEK))
  const signups = weeks.map((week) => ({ week, owner: 0, investor: 0 }))
  for (const u of users) {
    if (new Date(u.createdAt) < since) continue
    const row = signups.find((r) => r.week === weekStart(u.createdAt))
    if (row) row[u.role] += 1
  }

  // 2-3. Projects by sector and governorate
  const bySector = ranked(count(projects, (p) => p.sector))
  const byGovernorate = ranked(count(projects, (p) => p.governorate))

  // 4. Funnel: submitted -> approved -> interest -> accepted -> funded (distinct projects)
  const ids = (list) => new Set(list.map((x) => x.projectId))
  const withInterest = ids(interests)
  const withAccepted = ids(interests.filter((i) => i.status === 'accepted'))
  const funded = ids(investments)
  const funnel = [
    { id: 'submitted', value: projects.length },
    { id: 'approved', value: projects.filter((p) => ['approved', 'unfunded'].includes(p.status)).length },
    { id: 'interest', value: projects.filter((p) => withInterest.has(p.id)).length },
    { id: 'accepted', value: projects.filter((p) => withAccepted.has(p.id)).length },
    { id: 'funded', value: projects.filter((p) => funded.has(p.id)).length },
  ]

  // 5. Sectors investors express interest in
  const sectorOf = Object.fromEntries(projects.map((p) => [p.id, p.sector]))
  const interestSectors = ranked(count(interests.filter((i) => sectorOf[i.projectId]), (i) => sectorOf[i.projectId]))

  // 6. Where users heard about Fekrti
  const heard = HEARD.map((id) => ({ id, value: users.filter((u) => u.heardFrom === id).length }))
  const heardUnknown = users.filter((u) => !u.heardFrom).length

  // 7. Average review time: submission -> first admin decision, per project
  const submittedAt = {}
  const hours = []
  for (const d of decisions) {
    if (d.action === 'project.submitted') submittedAt[d.subjectId] = d.at
    else if (submittedAt[d.subjectId]) {
      hours.push((new Date(d.at) - new Date(submittedAt[d.subjectId])) / 3600000)
      delete submittedAt[d.subjectId]
    }
  }
  const avgReviewHours = hours.length ? hours.reduce((s, h) => s + h, 0) / hours.length : null

  // 8. Revenue (millimes): fees and plans, minus 50% refunds paid back
  const revenue = { projectFee: 0, plan: 0, refunded: 0 }
  for (const p of payments) {
    if (p.purpose === 'refund') revenue.refunded += p.status === 'refunded' ? p.amount : 0
    else revenue[p.purpose] = (revenue[p.purpose] || 0) + p.amount
  }
  revenue.net = revenue.projectFee + revenue.plan - revenue.refunded

  res.json({ generatedAt: new Date().toISOString(), signups, bySector, byGovernorate, funnel, interestSectors, heard, heardUnknown, reviews: { avgHours: avgReviewHours, count: hours.length }, revenue })
}
