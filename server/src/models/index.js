// All models + associations. The schema itself is owned by src/migrations (never sync()).
import { DataTypes as T } from 'sequelize'
import { sequelize } from '../config/db.js'
import User from './User.js'

const json = T.JSON
const define = (name, tableName, attrs, opts = {}) => sequelize.define(name, attrs, { tableName, ...opts })

export const Project = define('Project', 'projects', {
  id: { type: T.STRING(24), primaryKey: true },
  ownerId: { type: T.INTEGER.UNSIGNED, allowNull: false },
  name: { type: T.STRING(120), allowNull: false },
  tagline: json, pitch: json, problem: json, solution: json, useOfFunds: json,
  sector: { type: T.STRING(30), allowNull: false },
  governorate: { type: T.STRING(30), allowNull: false },
  stage: { type: T.STRING(30), allowNull: false },
  amountNeeded: { type: T.INTEGER.UNSIGNED, allowNull: false },
  rne: T.STRING(8),
  status: { type: T.STRING(20), allowNull: false, defaultValue: 'pending' },
  rejectionReason: json, team: json, logo: json, documents: json,
  logoDataUrl: T.TEXT('medium'),
  likesBase: { type: T.INTEGER.UNSIGNED, defaultValue: 0 },
  seedRatings: json,
  publishedAt: T.DATE,
  fundingDeadline: T.DATE,
  companyId: T.INTEGER.UNSIGNED,
  logoKey: T.STRING(48), // public logo file (GET /api/logos/:key)
  revenueSharePct: T.TINYINT.UNSIGNED, // 6–12 %, frozen once the admin approves the project
  shareCompletedAt: T.DATE, // every ticket reached its 1,4× cap
  feePaidAt: T.DATE, // fixed launch fee paid: the project becomes public (§5)
  commissionPct: T.TINYINT.UNSIGNED, // owner plan commission, frozen at approval (§7)
  commissionChargedAt: T.DATE,
  commissionMillimes: T.INTEGER.UNSIGNED,
  identityConfirmedAt: T.DATE, // project identity checked by the admin (§5): needed to publish
  dossierScore: T.TINYINT.UNSIGNED, // admin's project-file score 0-100, feeds the ranking (§6)
})

export const ProjectIdentity = define('ProjectIdentity', 'project_identities', {
  projectId: { type: T.STRING(24), allowNull: false, unique: true },
  identityDocumentId: { type: T.INTEGER.UNSIGNED, allowNull: false },
  status: { type: T.STRING(20), allowNull: false, defaultValue: 'pending' },
  note: T.TEXT,
  reviewedBy: T.INTEGER.UNSIGNED,
  reviewedAt: T.DATE,
})

// Proof that the project exists (photo, quote or invoice). Private file: admin only, audited.
export const ProjectProof = define('ProjectProof', 'project_proofs', {
  projectId: { type: T.STRING(24), allowNull: false },
  kind: { type: T.STRING(10), allowNull: false },
  name: { type: T.STRING(160), allowNull: false },
  key: { type: T.STRING(48), allowNull: false },
  uploadedBy: { type: T.INTEGER.UNSIGNED, allowNull: false },
})

export const Company = define('Company', 'companies', {
  ownerUserId: { type: T.INTEGER.UNSIGNED, allowNull: false },
  legalName: T.STRING(160), legalForm: T.STRING(20), rne: { type: T.STRING(8), unique: true },
  matriculeFiscal: T.STRING(20), address: T.STRING(255), governorate: T.STRING(30), creationDate: T.DATEONLY,
  managerName: T.STRING(120), activity: T.STRING(160),
  rneStatus: { type: T.STRING(20), defaultValue: 'not_checked' }, rneNote: T.TEXT, rneCheckedAt: T.DATE, rneCheckedBy: T.INTEGER.UNSIGNED,
})

export const RneConflict = define('RneConflict', 'rne_conflicts', {
  rne: T.STRING(8), attemptedBy: T.INTEGER.UNSIGNED, existingCompanyId: T.INTEGER.UNSIGNED, status: { type: T.STRING(12), defaultValue: 'open' }, note: T.TEXT,
})

export const InvestorProfile = define('InvestorProfile', 'investor_profiles', {
  userId: { type: T.INTEGER.UNSIGNED, primaryKey: true },
  kind: { type: T.STRING(12), defaultValue: 'individual' },
  companyId: T.INTEGER.UNSIGNED,
  organization: T.STRING(160), title: json, ticketMin: T.INTEGER.UNSIGNED, ticketMax: T.INTEGER.UNSIGNED,
  sectors: json, regions: json, bio: json,
  deals: { type: T.INTEGER.UNSIGNED, defaultValue: 0 }, isActive: { type: T.BOOLEAN, defaultValue: true },
  fameScore: { type: T.INTEGER.UNSIGNED, defaultValue: 0 }, joinedAt: T.DATEONLY,
})

export const IdentityDocument = define('IdentityDocument', 'identity_documents', {
  userId: { type: T.INTEGER.UNSIGNED, allowNull: false }, type: T.STRING(10), documentNumber: T.STRING(30), fullNameOnId: T.STRING(120),
  birthDate: T.DATEONLY, expiryDate: T.DATEONLY, files: json, status: { type: T.STRING(20), defaultValue: 'pending' },
  reviewedBy: T.INTEGER.UNSIGNED, reviewedAt: T.DATE, purgeAfter: T.DATE,
})

export const Verification = define('Verification', 'verifications', {
  subjectType: T.STRING(20), subjectId: T.STRING(24), status: { type: T.STRING(20), defaultValue: 'pending' },
  checklist: json, decisionNote: T.TEXT, requestedChanges: json, decidedBy: T.INTEGER.UNSIGNED, decidedAt: T.DATE,
})

export const Interest = define('Interest', 'interests', {
  projectId: T.STRING(24), investorId: T.INTEGER.UNSIGNED, message: json, status: { type: T.STRING(12), defaultValue: 'pending' },
})

export const Conversation = define('Conversation', 'conversations', {
  projectId: T.STRING(24), investorId: T.INTEGER.UNSIGNED, ownerId: T.INTEGER.UNSIGNED,
  ownerReadAt: T.DATE, investorReadAt: T.DATE, closedAt: T.DATE,
})

export const Message = define('Message', 'messages', { conversationId: T.INTEGER.UNSIGNED, from: T.STRING(10), text: T.TEXT })

export const Rating = define('Rating', 'ratings', {
  projectId: T.STRING(24), investorId: T.INTEGER.UNSIGNED, stars: T.TINYINT.UNSIGNED, comment: json,
  status: { type: T.STRING(12), defaultValue: 'pending' }, rejectionReason: T.TEXT, moderatedBy: T.INTEGER.UNSIGNED, moderatedAt: T.DATE,
})

export const Like = define('Like', 'likes', { projectId: T.STRING(24), userId: T.INTEGER.UNSIGNED })

export const Report = define('Report', 'reports', {
  projectId: T.STRING(24), reporterId: T.INTEGER.UNSIGNED, reporterName: T.STRING(120), reason: T.STRING(30), details: json,
  status: { type: T.STRING(12), defaultValue: 'open' },
})

export const Notification = define('Notification', 'notifications', {
  userId: T.INTEGER.UNSIGNED, type: T.STRING(40), projectId: T.STRING(24), actor: T.STRING(120), stars: T.TINYINT.UNSIGNED, meta: json, readAt: T.DATE,
})

export const Investment = define('Investment', 'investments', {
  projectId: T.STRING(24), investorId: T.INTEGER.UNSIGNED, amount: T.INTEGER.UNSIGNED, date: T.DATEONLY,
  confirmedByOwner: { type: T.BOOLEAN, defaultValue: false }, confirmedByInvestor: { type: T.BOOLEAN, defaultValue: false },
  totalReturned: { type: T.INTEGER.UNSIGNED, defaultValue: 0 }, lastPayoutAt: T.DATE,
  // reserved -> released_1 -> released_2 | disputed | cancelled | refunded (§8).
  status: { type: T.STRING(20), defaultValue: 'reserved' },
  paymentId: T.INTEGER.UNSIGNED, retractedAt: T.DATE, refundedAt: T.DATE,
  disputeOpenedAt: T.DATE, disputeReason: T.TEXT, firstReleaseAt: T.DATE, secondReleaseAt: T.DATE,
})

// Only the brand + last 4 digits are kept (§8): a card is never stored in full.
export const PaymentCard = define('PaymentCard', 'payment_cards', {
  userId: T.INTEGER.UNSIGNED, brand: T.STRING(20), first2: T.STRING(2), last4: T.STRING(4),
  expiryMonth: T.TINYINT.UNSIGNED, expiryYear: T.SMALLINT.UNSIGNED, isDefault: { type: T.BOOLEAN, defaultValue: false },
})

export const Payout = define('Payout', 'payouts', {
  projectId: T.STRING(24), investmentId: T.INTEGER.UNSIGNED, investorId: T.INTEGER.UNSIGNED,
  month: T.STRING(7), revenue: T.INTEGER.UNSIGNED, amount: T.INTEGER.UNSIGNED,
  status: { type: T.STRING(12), defaultValue: 'due' }, paidAt: T.DATE,
  settlementRef: T.STRING(60), proofKey: T.STRING(64), settledBy: T.INTEGER.UNSIGNED,
})

// Monthly revenue declaration with its supporting document (private file, admin only) and its mismatch status.
export const RevenueDeclaration = define('RevenueDeclaration', 'revenue_declarations', {
  projectId: { type: T.STRING(24), allowNull: false },
  month: { type: T.STRING(7), allowNull: false },
  revenue: { type: T.INTEGER.UNSIGNED, allowNull: false },
  docKey: { type: T.STRING(48), allowNull: false },
  docName: { type: T.STRING(160), allowNull: false },
  status: { type: T.STRING(12), defaultValue: 'normal' }, // normal | flagged | cleared
  flagReason: T.STRING(30), flagNote: T.TEXT, flaggedBy: T.INTEGER.UNSIGNED, flaggedAt: T.DATE, declaredBy: T.INTEGER.UNSIGNED,
})

export const RefundRequest = define('RefundRequest', 'refund_requests', {
  userId: T.INTEGER.UNSIGNED, role: T.STRING(10), amount: T.INTEGER.UNSIGNED, currency: { type: T.STRING(3), defaultValue: 'TND' },
  reason: T.TEXT, status: { type: T.STRING(12), defaultValue: 'pending' }, paymentIds: json,
  decidedBy: T.INTEGER.UNSIGNED, decidedAt: T.DATE, decisionNote: T.TEXT,
  settledAt: T.DATE, settlementRef: T.STRING(60), proofKey: T.STRING(64), settledBy: T.INTEGER.UNSIGNED, paymentId: T.INTEGER.UNSIGNED,
})

// The Circle (Phase 3): one membership row per investor (pending | approved | active | rejected).
export const CercleMembership = define('CercleMembership', 'cercle_memberships', {
  userId: { type: T.INTEGER.UNSIGNED, allowNull: false, unique: true },
  status: { type: T.STRING(12), allowNull: false, defaultValue: 'pending' },
  decisionNote: T.TEXT,
  decidedBy: T.INTEGER.UNSIGNED,
  decidedAt: T.DATE,
  startsAt: T.DATE,
  expiresAt: T.DATE,
  paymentId: T.INTEGER.UNSIGNED,
})

export const AppSetting = define('AppSetting', 'app_settings', {
  key: T.STRING(30), value: json, effectiveAt: T.DATE, createdBy: T.INTEGER.UNSIGNED, note: T.TEXT,
})

// One-time password reset links (Phase 4): only the SHA-256 hash of the token is stored, never the token itself.
export const PasswordResetToken = define('PasswordResetToken', 'password_reset_tokens', {
  userId: { type: T.INTEGER.UNSIGNED, allowNull: false },
  tokenHash: { type: T.STRING(64), allowNull: false, unique: true },
  expiresAt: { type: T.DATE, allowNull: false },
  usedAt: T.DATE,
  createdBy: T.INTEGER.UNSIGNED,
})

export const Payment = define('Payment', 'payments', {
  userId: T.INTEGER.UNSIGNED, purpose: T.STRING(20), amount: T.INTEGER.UNSIGNED, currency: { type: T.STRING(3), defaultValue: 'TND' },
  provider: { type: T.STRING(20), defaultValue: 'demo-card' }, providerPaymentId: T.STRING(100), status: { type: T.STRING(20), defaultValue: 'pending' },
  projectId: T.STRING(24), plan: T.STRING(10), refundOf: T.INTEGER.UNSIGNED, rawVerify: json,
  cardId: T.INTEGER.UNSIGNED, investmentId: T.INTEGER.UNSIGNED,
  settledAt: T.DATE, settlementRef: T.STRING(60), proofKey: T.STRING(64),
})

export const AuditLog = define('AuditLog', 'audit_logs', {
  id: { type: T.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  actorId: T.INTEGER.UNSIGNED, action: T.STRING(60), subjectType: T.STRING(30), subjectId: T.STRING(40), meta: json,
  at: { type: T.DATE, defaultValue: T.NOW },
}, { timestamps: false })

export const Event = define('Event', 'events', {
  id: { type: T.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  name: T.STRING(40), userId: T.INTEGER.UNSIGNED, props: json, at: { type: T.DATE, defaultValue: T.NOW },
}, { timestamps: false })

// Append-only audit trail: block updates and deletes at the model level too.
const appendOnly = () => { throw new Error('AuditLog is append-only') }
AuditLog.addHook('beforeUpdate', appendOnly)
AuditLog.addHook('beforeDestroy', appendOnly)
AuditLog.addHook('beforeBulkUpdate', appendOnly)
AuditLog.addHook('beforeBulkDestroy', appendOnly)

Project.belongsTo(User, { as: 'owner', foreignKey: 'ownerId' })
User.hasMany(Project, { foreignKey: 'ownerId' })
User.hasOne(InvestorProfile, { as: 'investorProfile', foreignKey: 'userId' })
InvestorProfile.belongsTo(User, { as: 'user', foreignKey: 'userId' })
Company.belongsTo(User, { as: 'owner', foreignKey: 'ownerUserId' })
Interest.belongsTo(User, { as: 'investor', foreignKey: 'investorId' })
Interest.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Conversation.belongsTo(User, { as: 'investor', foreignKey: 'investorId' })
Conversation.belongsTo(User, { as: 'owner', foreignKey: 'ownerId' })
Conversation.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Conversation.hasMany(Message, { as: 'messages', foreignKey: 'conversationId' })
Rating.belongsTo(User, { as: 'investor', foreignKey: 'investorId' })
Investment.belongsTo(User, { as: 'investor', foreignKey: 'investorId' })
Payout.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Payout.belongsTo(Investment, { as: 'investment', foreignKey: 'investmentId' })
Payout.belongsTo(User, { as: 'investor', foreignKey: 'investorId' })
Project.hasMany(Payout, { as: 'payouts', foreignKey: 'projectId' })
Investment.hasMany(Payout, { as: 'payouts', foreignKey: 'investmentId' })
Report.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Investment.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Payment.belongsTo(User, { as: 'user', foreignKey: 'userId' })
RefundRequest.belongsTo(User, { as: 'user', foreignKey: 'userId' })
Project.belongsTo(Company, { as: 'company', foreignKey: 'companyId' })
Project.hasMany(ProjectProof, { as: 'proofs', foreignKey: 'projectId' })
ProjectProof.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
RevenueDeclaration.belongsTo(Project, { as: 'project', foreignKey: 'projectId' })
Project.hasMany(RevenueDeclaration, { as: 'declarations', foreignKey: 'projectId' })
IdentityDocument.belongsTo(User, { as: 'user', foreignKey: 'userId' })
PasswordResetToken.belongsTo(User, { as: 'user', foreignKey: 'userId' })
CercleMembership.belongsTo(User, { as: 'investor', foreignKey: 'userId' })
RneConflict.belongsTo(User, { as: 'attempter', foreignKey: 'attemptedBy' })
RneConflict.belongsTo(Company, { as: 'existingCompany', foreignKey: 'existingCompanyId' })

export { User, sequelize }
