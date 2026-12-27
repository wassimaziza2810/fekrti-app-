// Builds the JSON shapes the client services already used in v2 (same field names), from DB rows.
import { Op, fn, col } from 'sequelize'
import { Project, User, InvestorProfile, Like, Rating, Investment, Company, Verification, ProjectProof } from '../models/index.js'
import { effectivePlan } from './pricing.js'
import { rankScore } from './ranking.js'
import { proofView } from './proofs.js'

const API_PUBLIC_URL = (process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}/api`).replace(/\/$/, '')
export const logoUrl = (key) => `${API_PUBLIC_URL}/logos/${key}`

const OWNER_ATTRS = ['id', 'fullName', 'email', 'subscriptionPlan', 'planExpiresAt', 'isVerified']

/** A project is public only when it is active AND its owner is verified (brief v3 §3.1). */
// Public = approved by the admin, owner verified, project identity checked (§5) and the fixed launch fee paid (§5).
export const PUBLIC_PROJECT = { status: 'approved', publishedAt: { [Op.ne]: null }, identityConfirmedAt: { [Op.ne]: null }, '$owner.isVerified$': true }

export function visibleWhere(viewer) {
  if (viewer?.role === 'admin') return {}
  if (viewer?.role === 'owner') return { [Op.or]: [PUBLIC_PROJECT, { ownerId: viewer.id }] }
  return PUBLIC_PROJECT
}

export function ratingStats(h) {
  const count = [1, 2, 3, 4, 5].reduce((s, k) => s + (h[k] || 0), 0)
  const sum = [1, 2, 3, 4, 5].reduce((s, k) => s + k * (h[k] || 0), 0)
  return { count, average: count ? sum / count : 0 }
}

export const investorView = (u) => {
  const p = u.investorProfile || {}
  return {
    id: u.id, name: u.fullName, organization: p.organization || '', title: p.title || null, ticketMin: p.ticketMin, ticketMax: p.ticketMax,
    sectors: p.sectors || [], governorate: u.governorate, deals: p.deals || 0, isActive: p.isActive ?? true, fameScore: p.fameScore || 0,
    joinedAt: p.joinedAt || u.createdAt, bio: p.bio || null, isVerified: u.isVerified,
  }
}
export const investorInclude = { model: InvestorProfile, as: 'investorProfile' }

/** Enrich project rows: likes, approved ratings, confirmed investments, and the viewer's own like/rating. */
export async function serializeProjects(rows, viewer) {
  if (!rows.length) return []
  const ids = rows.map((p) => p.id)
  const [likeCounts, myLikes, ratings, investments] = await Promise.all([
    Like.findAll({ where: { projectId: ids }, attributes: ['projectId', [fn('COUNT', col('id')), 'n']], group: ['projectId'], raw: true }),
    viewer ? Like.findAll({ where: { projectId: ids, userId: viewer.id }, raw: true }) : [],
    Rating.findAll({ where: { projectId: ids, [Op.or]: [{ status: 'approved' }, ...(viewer ? [{ investorId: viewer.id }] : [])] }, raw: true }),
    Investment.findAll({ where: { projectId: ids, confirmedByOwner: true, confirmedByInvestor: true }, include: [{ model: User, as: 'investor', attributes: ['id', 'fullName'] }], order: [['date', 'ASC']] }),
  ])
  // Owner/admin extras: the company details and the latest admin decision (flagged fields to fix).
  const ownIds = rows.filter((p) => viewer && (viewer.role === 'admin' || viewer.id === p.ownerId)).map((p) => p.id)
  const [companies, decisions, proofs] = ownIds.length
    ? await Promise.all([
        Company.findAll({ where: { id: rows.filter((p) => ownIds.includes(p.id) && p.companyId).map((p) => p.companyId) }, raw: true }),
        Verification.findAll({ where: { subjectType: 'project', subjectId: ownIds }, order: [['id', 'DESC']], raw: true }),
        // Proof that the project exists: only the owner and the admin see the list (never a storage key).
        ProjectProof.findAll({ where: { projectId: ownIds }, order: [['id', 'ASC']], raw: true }),
      ])
    : [[], [], []]
  const likes = Object.fromEntries(likeCounts.map((r) => [r.projectId, Number(r.n)]))
  const liked = new Set(myLikes.map((l) => l.projectId))
  return rows.map((p) => {
    const histogram = { ...(p.seedRatings || {}) }
    let myRating = 0
    let myRatingStatus = null
    let myComment = null
    for (const r of ratings) {
      if (r.projectId !== p.id) continue
      if (r.status === 'approved') histogram[r.stars] = (histogram[r.stars] || 0) + 1
      if (viewer && r.investorId === viewer.id) [myRating, myRatingStatus, myComment] = [r.stars, r.status, r.comment]
    }
    const inv = investments.filter((i) => i.projectId === p.id).map((i) => ({ investorId: i.investorId, investorName: i.investor?.fullName, amount: i.amount, date: i.date }))
    const stats = ratingStats(histogram)
    const raised = inv.reduce((s, i) => s + i.amount, 0)
    // The ranking is computed here once, so every screen agrees and no plan can buy a place (§4, §6).
    const rank = rankScore({
      ratingAvg: stats.average, ratingCount: stats.count, amountNeeded: p.amountNeeded, amountRaised: raised,
      confirmedCount: inv.length, lastActivityAt: inv.length ? inv[inv.length - 1].date : p.publishedAt, dossierScore: p.dossierScore,
    })
    const own = viewer && (viewer.role === 'admin' || viewer.id === p.ownerId)
    return {
      id: p.id, name: p.name, tagline: p.tagline, pitch: p.pitch, problem: p.problem, solution: p.solution, useOfFunds: p.useOfFunds,
      sector: p.sector, governorate: p.governorate, stage: p.stage, amountNeeded: p.amountNeeded, amountRaised: raised,
      score: rank.score, rankEligible: rank.ranked, rankParts: rank.parts,
      rne: p.rne, status: p.status, rejectionReason: p.rejectionReason, team: p.team || [], logo: p.logo, logoDataUrl: p.logoKey ? logoUrl(p.logoKey) : p.logoDataUrl, companyId: p.companyId, documents: p.documents || [],
      createdAt: p.createdAt, publishedAt: p.publishedAt, fundingDeadline: p.fundingDeadline,
      feePaidAt: p.feePaidAt, commissionPct: p.commissionPct, identityConfirmedAt: p.identityConfirmedAt, // launch fee only due once approved (§5)
      ownerId: p.ownerId, ownerName: p.owner?.fullName, ownerPlan: effectivePlan(p.owner), ownerVerified: Boolean(p.owner?.isVerified),
      ownerEmail: own ? p.owner?.email : null, // emails stay private: only the owner and the admin see it
      // The viewer's own like is not in `likes`: the client adds it back optimistically.
      likes: (p.likesBase || 0) + (likes[p.id] || 0) - (liked.has(p.id) ? 1 : 0), liked: liked.has(p.id), ratings: histogram, ratingAvg: stats.average, ratingCount: stats.count, myRating, myRatingStatus, myComment,
      investments: inv,
      ...(own && {
        proofs: proofs.filter((x) => x.projectId === p.id).map(proofView),
        company: (({ legalName, legalForm, rne, matriculeFiscal, address, governorate, creationDate, managerName, activity, rneStatus }) => ({ legalName, legalForm, rne, matriculeFiscal, address, governorate, creationDate, managerName, activity, rneStatus }))(companies.find((c) => c.id === p.companyId) || {}),
        review: (({ status, decisionNote, requestedChanges, decidedAt } = {}) => (status ? { status, note: decisionNote, requestedChanges: requestedChanges || [], at: decidedAt } : null))(decisions.find((d) => d.subjectId === p.id)),
      }),
    }
  })
}

const ownerInclude = { model: User, as: 'owner', attributes: OWNER_ATTRS }

/** Projects the viewer may see, newest first. */
export async function loadProjects(viewer, where = {}) {
  const rows = await Project.findAll({ where: { [Op.and]: [visibleWhere(viewer), where] }, include: [ownerInclude], order: [['createdAt', 'DESC']] })
  return serializeProjects(rows, viewer)
}

/** Embeds for interests/conversations/notifications: the viewer is a party, so no public filter. */
export async function projectsById(ids, viewer) {
  const unique = [...new Set(ids.filter(Boolean))]
  if (!unique.length) return {}
  const rows = await Project.findAll({ where: { id: unique }, include: [ownerInclude] })
  return Object.fromEntries((await serializeProjects(rows, viewer)).map((p) => [p.id, p]))
}
