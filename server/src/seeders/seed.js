// Seed: demo accounts + the whole v2 dummy dataset as DB rows. Run after `npm run migrate`.
// Users are upserted (real accounts are kept); demo business data is reset on every run.
import 'dotenv/config'
import bcrypt from 'bcrypt'
import { sequelize, User, Project, Company, InvestorProfile, Interest, Conversation, Message, Rating, Like, Report, Notification, Investment, Payment, RneConflict, IdentityDocument } from '../models/index.js'
import { PROJECTS } from './data/projects.js'
import { INVESTORS } from './data/investors.js'
import { FEEDBACK, INTERESTS, CONVERSATIONS, REPORTS } from './data/activity.js'

// Demo users and their companies start verified so the demo looks full (brief v3 §2).
const DEMO = [
  { fullName: 'Admin Fekrti', email: 'admin@fekrti.tn', role: 'admin', governorate: 'tunis' },
  { fullName: 'Amira Ben Salah', email: 'owner.basic@fekrti.tn', role: 'owner', subscriptionPlan: 'basic', governorate: 'sfax', phone: '+216 22 345 678' },
  { fullName: 'Youssef Trabelsi', email: 'owner.pro@fekrti.tn', role: 'owner', subscriptionPlan: 'pro', governorate: 'tunis', phone: '+216 98 112 233', acceptedRulesAt: new Date('2026-03-02') },
  { fullName: 'Salma Jebali', email: 'owner.proplus@fekrti.tn', role: 'owner', subscriptionPlan: 'proplus', governorate: 'sousse', phone: '+216 55 908 761', acceptedRulesAt: new Date('2025-11-14') },
  { fullName: 'Karim Mansour', email: 'investor.one@fekrti.tn', role: 'investor', governorate: 'tunis', phone: '+216 20 400 500' },
  { fullName: 'Leila Haddad', email: 'investor.two@fekrti.tn', role: 'investor', governorate: 'nabeul', preferredLanguage: 'ar' },
]
const HASH_PLANS = ['basic', 'pro', 'proplus'] // v2 plan of the non-demo dummy owners (keeps the ranking identical)
const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'sarl', 'sole']
const STATUS = { active: 'approved', pending: 'in_review', rejected: 'rejected' } // v2 dataset -> v3 state machine

if (!process.env.SEED_ADMIN_PASSWORD || !process.env.SEED_DEMO_PASSWORD) {
  console.error('Set SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD before seeding.')
  process.exit(1)
}

const adminHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
const demoHash = await bcrypt.hash(process.env.SEED_DEMO_PASSWORD, 12)
const users = {} // email -> User

async function upsertUser(u) {
  const values = { isVerified: true, verificationStatus: 'verified', ...u, passwordHash: u.role === 'admin' ? adminHash : demoHash }
  // Paid demo plans need an expiry: effectivePlan() treats a missing planExpiresAt as an expired (Basic) plan.
  if (values.subscriptionPlan && values.subscriptionPlan !== 'basic' && !values.planExpiresAt) values.planExpiresAt = new Date(Date.now() + 30 * 86400000)
  const [user, created] = await User.findOrCreate({ where: { email: u.email }, defaults: values })
  if (!created) await user.update(values)
  users[u.email] = user
  return created
}

// 1. Users: demo accounts, then every dummy owner and investor becomes a real (verified) user.
for (const u of DEMO) console.log(`${(await upsertUser(u)) ? 'created' : 'updated'} ${u.role.padEnd(8)} ${u.email}`)
for (const p of PROJECTS) {
  if (users[p.ownerEmail]) continue
  await upsertUser({ fullName: p.ownerName, email: p.ownerEmail, role: 'owner', governorate: p.governorate, subscriptionPlan: HASH_PLANS[Number(p.id.replace(/\D/g, '')) % 3] })
}
const investorUser = {} // dataset id (i01) -> user id
for (const i of INVESTORS) {
  if (!users[i.email]) await upsertUser({ fullName: i.name, email: i.email, role: 'investor', governorate: i.governorate })
  const userId = users[i.email].id
  investorUser[i.id] = userId
  await InvestorProfile.upsert({ userId, kind: 'individual', organization: i.organization, title: i.title, ticketMin: i.ticketMin, ticketMax: i.ticketMax, sectors: i.sectors, regions: [i.governorate], bio: i.bio, deals: i.deals, isActive: i.isActive, fameScore: i.fameScore, joinedAt: i.joinedAt })
}
const inv = (id) => investorUser[id]
const nameOfInvestor = (id) => users[INVESTORS.find((i) => i.id === id).email].fullName

// 1b. Identity documents: a project waiting in review can only be approved once its owner's ID is on file (§5).
//    Demo CINs get readable numbers and the account's name, so the admin's automatic name check passes.
const pending = PROJECTS.filter((p) => p.status === 'pending')
for (const [i, p] of pending.entries()) {
  const owner = users[p.ownerEmail]
  await IdentityDocument.findOrCreate({
    where: { userId: owner.id },
    defaults: { userId: owner.id, type: 'cin', documentNumber: String(90000000 + i), fullNameOnId: owner.fullName, birthDate: `${1985 + (i % 12)}-0${(i % 9) + 1}-15`, status: 'verified' },
  })
}
console.log(`identity documents for ${pending.length} owner(s) waiting in review`)

// 2. Reset demo business data (dev only: never run the seed on a production database with real payments).
//    Users, investor profiles and the append-only audit log are kept.
await sequelize.query('SET FOREIGN_KEY_CHECKS = 0')
for (const M of [Message, Conversation, Interest, Rating, Like, Report, Notification, Investment, Payment, RneConflict, Company, Project]) await M.destroy({ where: {}, truncate: true })
await sequelize.query('SET FOREIGN_KEY_CHECKS = 1')

// 3. Projects. Ratings that come with a written comment become Rating rows; the rest stay as a historical histogram.
const day = 86400000
await Project.bulkCreate(
  PROJECTS.map((p) => {
    const seedRatings = { ...p.ratings }
    FEEDBACK.filter((f) => f.projectId === p.id).forEach((f) => (seedRatings[f.stars] -= 1))
    const createdAt = new Date(p.createdAt)
    return {
      id: p.id, ownerId: users[p.ownerEmail].id, name: p.name, tagline: p.tagline, pitch: p.pitch, problem: p.problem, solution: p.solution, useOfFunds: p.useOfFunds,
      sector: p.sector, governorate: p.governorate, stage: p.stage, amountNeeded: p.amountNeeded, rne: p.rne, status: STATUS[p.status], rejectionReason: p.rejectionReason,
      team: p.team, logo: p.logo, documents: p.documents, likesBase: p.likes, seedRatings, createdAt, updatedAt: createdAt,
      publishedAt: p.status === 'active' ? createdAt : null,
      fundingDeadline: null, // ponytail: seeded projects predate the v3 fee, so they have no funding window or refund
    }
  }),
)
await Company.bulkCreate(
  PROJECTS.map((p, i) => ({
    ownerUserId: users[p.ownerEmail].id, legalName: `${p.name} ${LEGAL_FORMS[i % 5].toUpperCase()}`, legalForm: LEGAL_FORMS[i % 5], rne: p.rne,
    matriculeFiscal: `${p.rne}/A/M/000`, governorate: p.governorate, managerName: p.ownerName, activity: p.sector, creationDate: p.createdAt,
    rneStatus: 'verified', rneNote: 'Seed', rneCheckedAt: new Date(p.createdAt),
  })),
)
// Link every project to its company (same RNE).
for (const c of await Company.findAll({ raw: true })) await Project.update({ companyId: c.id }, { where: { rne: c.rne } })
await Investment.bulkCreate(PROJECTS.flatMap((p) => p.investments.map((x) => ({ projectId: p.id, investorId: inv(x.investorId), amount: x.amount, date: x.date, confirmedByOwner: true, confirmedByInvestor: true, createdAt: new Date(x.date), updatedAt: new Date(x.date) }))))
await Rating.bulkCreate(FEEDBACK.map((f) => ({ projectId: f.projectId, investorId: inv(f.investorId), stars: f.stars, comment: f.comment, status: 'approved', moderatedAt: new Date(f.at), createdAt: new Date(f.at), updatedAt: new Date(f.at) })))
await Interest.bulkCreate(INTERESTS.map((i) => ({ projectId: i.projectId, investorId: inv(i.investorId), message: i.message, status: i.status, createdAt: new Date(i.at), updatedAt: new Date(i.at) })))
for (const c of CONVERSATIONS) {
  const first = new Date(c.messages[0]?.at || Date.now())
  const conv = await Conversation.create({ projectId: c.projectId, investorId: inv(c.investorId), ownerId: users[c.ownerEmail].id, createdAt: first, updatedAt: first })
  await Message.bulkCreate(c.messages.map((m) => ({ conversationId: conv.id, from: m.from, text: m.text, createdAt: new Date(m.at), updatedAt: new Date(m.at) })))
}
await Report.bulkCreate(REPORTS.map((r) => ({ projectId: r.projectId, reporterId: inv(r.reporterId), reporterName: nameOfInvestor(r.reporterId), reason: r.reason, details: r.details, status: r.status, createdAt: new Date(r.at), updatedAt: new Date(r.at) })))

// 4. Notifications (what v2 derived on the fly), read up to now so the demo starts clean except the newest.
const now = new Date()
const notes = []
const note = (userId, type, at, extra = {}) => notes.push({ userId, type, createdAt: new Date(at), updatedAt: new Date(at), readAt: new Date(at) < new Date(now - 14 * day) ? now : null, actor: 'Fekrti', ...extra })
for (const u of Object.values(users)) note(u.id, 'welcome', u.createdAt)
for (const i of INTERESTS) {
  const p = PROJECTS.find((x) => x.id === i.projectId)
  note(users[p.ownerEmail].id, 'interestReceived', i.at, { projectId: p.id, actor: nameOfInvestor(i.investorId) })
  if (i.status !== 'pending') note(inv(i.investorId), i.status === 'accepted' ? 'interestAccepted' : 'interestDeclined', i.at, { projectId: p.id, actor: p.ownerName })
}
for (const f of FEEDBACK) note(users[PROJECTS.find((x) => x.id === f.projectId).ownerEmail].id, 'newRating', f.at, { projectId: f.projectId, actor: nameOfInvestor(f.investorId), stars: f.stars })
for (const p of PROJECTS.filter((x) => x.status !== 'pending')) note(users[p.ownerEmail].id, p.status === 'active' ? 'projectApproved' : 'projectRejected', p.createdAt, { projectId: p.id })
await Notification.bulkCreate(notes)

console.log(`seeded ${Object.keys(users).length} users, ${PROJECTS.length} projects, ${FEEDBACK.length} ratings, ${INTERESTS.length} interests, ${CONVERSATIONS.length} conversations, ${notes.length} notifications`)
await sequelize.close()
