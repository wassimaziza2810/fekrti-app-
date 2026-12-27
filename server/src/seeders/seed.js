// Seed: demo accounts + the whole v2 dummy dataset as DB rows. Run after `npm run migrate`.
// Users are upserted (real accounts are kept); demo business data is reset on every run.
import 'dotenv/config'
import bcrypt from 'bcrypt'
import { sequelize, User, Project, Company, InvestorProfile, Interest, Conversation, Message, Rating, Like, Report, Notification, Investment, Payment, RefundRequest, Payout, RneConflict, IdentityDocument, ProjectProof, RevenueDeclaration, CercleMembership } from '../models/index.js'
import { storage } from '../services/storage.js'
import { declareMonthlyRevenue } from '../services/payouts.js'
import { oneYearFrom } from '../services/cercleRules.js'
import { PROJECTS } from './data/projects.js'
import { INVESTORS } from './data/investors.js'
import { FEEDBACK, INTERESTS, CONVERSATIONS, REPORTS } from './data/activity.js'

// Demo users and their companies start verified so the demo looks full (brief v3 §2).
const DEMO = [
  { fullName: 'Admin Fekrti', email: 'admin@fekrti.tn', role: 'admin', adminRole: 'principal', governorate: 'tunis' },
  { fullName: 'Nadia Belhadj', email: 'verifier@fekrti.tn', role: 'admin', adminRole: 'verifier', governorate: 'tunis' }, // Phase 3: verification only
  { fullName: 'Amira Ben Salah', email: 'owner.basic@fekrti.tn', role: 'owner', subscriptionPlan: 'basic', governorate: 'sfax', phone: '+216 22 345 678' },
  { fullName: 'Youssef Trabelsi', email: 'owner.pro@fekrti.tn', role: 'owner', subscriptionPlan: 'pro', governorate: 'tunis', phone: '+216 98 112 233', acceptedRulesAt: new Date('2026-03-02') },
  { fullName: 'Salma Jebali', email: 'owner.proplus@fekrti.tn', role: 'owner', subscriptionPlan: 'proplus', governorate: 'sousse', phone: '+216 55 908 761', acceptedRulesAt: new Date('2025-11-14') },
  { fullName: 'Karim Mansour', email: 'investor.one@fekrti.tn', role: 'investor', governorate: 'tunis', phone: '+216 20 400 500' },
  { fullName: 'Leila Haddad', email: 'investor.two@fekrti.tn', role: 'investor', governorate: 'nabeul', preferredLanguage: 'ar' },
]
const HASH_PLANS = ['basic', 'pro', 'proplus'] // v2 plan of the non-demo dummy owners (keeps the ranking identical)
const LEGAL_FORMS = ['sarl', 'suarl', 'sa', 'sarl', 'sole']
const STATUS = { active: 'approved', pending: 'in_review', rejected: 'rejected' } // v2 dataset -> v3 state machine

// Safety (Phase 4): the seed resets demo business data. Never run it on a database that holds data to keep.
// A production process refuses unless the operator confirms on purpose: SEED_ALLOW_PRODUCTION=yes.
if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'yes') {
  console.error('Refusing to seed: NODE_ENV=production and the seed resets demo data. Set SEED_ALLOW_PRODUCTION=yes only for a demo database.')
  process.exit(1)
}
if (!process.env.SEED_ADMIN_PASSWORD || !process.env.SEED_DEMO_PASSWORD) {
  console.error('Set SEED_ADMIN_PASSWORD and SEED_DEMO_PASSWORD before seeding.')
  process.exit(1)
}

const adminHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
const demoHash = await bcrypt.hash(process.env.SEED_DEMO_PASSWORD, 12)
const users = {} // email -> User

async function upsertUser(u) {
  const values = { isVerified: true, verificationStatus: 'verified', ...u, subscriptionPlan: u.subscriptionPlan || 'basic', passwordHash: u.role === 'admin' ? adminHash : demoHash }
  // Paid demo plans need an expiry: effectivePlan() treats a missing planExpiresAt as an expired (Basic) plan.
  if (values.subscriptionPlan && values.subscriptionPlan !== 'basic' && !values.planExpiresAt) values.planExpiresAt = new Date(Date.now() + 30 * 86400000)
  if (values.subscriptionPlan === 'basic') values.planExpiresAt = null // reset leftovers from earlier demo sessions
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

// 1b. Identity documents: every seeded owner has a verified ID on file, so a new project can be submitted (§5).
//    Demo CINs get readable numbers and the account's name, so the admin's automatic name check passes.
const ownerEmails = [...new Set([...DEMO.filter((u) => u.role === 'owner').map((u) => u.email), ...PROJECTS.map((p) => p.ownerEmail)])]
let docsCreated = 0
for (const [i, email] of ownerEmails.entries()) {
  const owner = users[email]
  const [, created] = await IdentityDocument.findOrCreate({
    where: { userId: owner.id },
    defaults: { userId: owner.id, type: 'cin', documentNumber: String(90000000 + i), fullNameOnId: owner.fullName, birthDate: `${1985 + (i % 12)}-0${(i % 9) + 1}-15`, status: 'verified', reviewedAt: new Date() },
  })
  if (created) docsCreated += 1
}
console.log(`identity documents for ${ownerEmails.length} owner(s) (${docsCreated} created)`)

// 2. Reset demo business data (dev only: never run the seed on a production database with real payments).
//    Users, investor profiles and the append-only audit log are kept. The demo proof and revenue files go
//    with their rows, so a re-seed leaves no orphan file in storage/private.
const oldDemoFiles = [
  ...(await ProjectProof.findAll({ attributes: ['key'], raw: true })).map((r) => r.key),
  ...(await RevenueDeclaration.findAll({ attributes: ['docKey'], raw: true })).map((r) => r.docKey),
]
await sequelize.query('SET FOREIGN_KEY_CHECKS = 0')
for (const M of [RefundRequest, Message, Conversation, Interest, Rating, Like, Report, Notification, Investment, Payment, RevenueDeclaration, Payout, RneConflict, Company, ProjectProof, Project, CercleMembership]) await M.destroy({ where: {}, truncate: true })
await sequelize.query('SET FOREIGN_KEY_CHECKS = 1')
for (const key of oldDemoFiles) await storage.remove('private', key).catch(() => {})

// 2b. The Circle (Phase 3): one active member (investor.one) and one request waiting for the principal admin.
const paidAt = new Date(Date.now() - 40 * 86400000)
await CercleMembership.bulkCreate([
  { userId: users['investor.one@fekrti.tn'].id, status: 'active', decidedBy: users['admin@fekrti.tn'].id, decidedAt: paidAt, startsAt: paidAt, expiresAt: oneYearFrom(paidAt) },
  { userId: users['investor.two@fekrti.tn'].id, status: 'pending' },
])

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
      feePaidAt: p.status === 'active' ? createdAt : null, // seeded live projects already paid their launch fee
      identityConfirmedAt: p.status === 'active' ? createdAt : null, // and passed the identity check, so they are public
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

// 3b. Proof that the project exists: fictitious private PDFs (never real documents in the demo).
// One tiny valid PDF per proof, generated here; the admin opens them from the verification room.
const demoPdf = (line) => {
  const content = `BT /F1 14 Tf 50 760 Td (${line}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  objects.forEach((body, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${body}\nendobj\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
const proofRows = []
for (const p of PROJECTS) {
  const kinds = p.status === 'active' ? ['invoice', 'quote'] : ['quote']
  for (const kind of kinds) {
    const key = await storage.put('private', demoPdf(`Fictitious demo document - ${kind} - project ${p.id}`), 'pdf')
    proofRows.push({ projectId: p.id, kind, name: `${kind}-${p.id}.pdf`, key, uploadedBy: users[p.ownerEmail].id, createdAt: new Date(p.createdAt), updatedAt: new Date(p.createdAt) })
  }
}
await ProjectProof.bulkCreate(proofRows)
console.log(`seeded ${proofRows.length} project proofs (fictitious PDFs)`)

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

// 5. Demo revenue declarations (fictitious documents): DataSouk declares two months, the second one jumps by more
//    than 50 % so the admin sees a flagged mismatch; Shams Gabès declares one normal month.
const declarations = [
  { projectId: 'p01', month: '2026-10', revenue: 5000 },
  { projectId: 'p01', month: '2026-11', revenue: 12000 },
  { projectId: 'p02', month: '2026-11', revenue: 4000 },
]
for (const d of declarations) {
  const project = await Project.findByPk(d.projectId)
  const key = await storage.put('private', demoPdf(`Fictitious demo document - revenue declaration ${d.month} - project ${d.projectId}`), 'pdf')
  await declareMonthlyRevenue(project, { month: d.month, revenue: d.revenue, doc: { key, name: `declaration-${d.projectId}-${d.month}.pdf` }, declaredBy: project.ownerId })
}
console.log(`seeded ${declarations.length} revenue declarations`)
console.log(`seeded ${Object.keys(users).length} users, ${PROJECTS.length} projects, ${FEEDBACK.length} ratings, ${INTERESTS.length} interests, ${CONVERSATIONS.length} conversations, ${notes.length} notifications`)
await sequelize.close()
