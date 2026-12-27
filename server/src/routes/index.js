import { Router } from 'express'
import { body, param, query } from 'express-validator'
import rateLimit from 'express-rate-limit'
import { asyncH, optionalAuth, requireAdmin, requireAuth, requireRole, requireVerified, validate } from '../middlewares/index.js'
import { GOVERNORATES, LANGUAGES, PLANS, ROLES } from '../config/db.js'
import * as auth from '../controllers/authController.js'
import * as users from '../controllers/userController.js'
import * as admin from '../controllers/adminController.js'
import * as projects from '../controllers/projectController.js'
import * as social from '../controllers/socialController.js'
import * as verification from '../controllers/verificationController.js'
import { identityUpload, proofUpload, revenueUpload, settlementUpload } from '../middlewares/upload.js'
import * as room from '../controllers/roomController.js'
import * as payments from '../controllers/paymentController.js'
import * as share from '../controllers/shareController.js'
import * as account from '../controllers/accountController.js'
import { insights, dashboard } from '../controllers/insightsController.js'
import * as money from '../controllers/moneyController.js'
import * as settle from '../controllers/settlementController.js'
import * as refunds from '../controllers/refundRequestController.js'
import * as settings from '../controllers/settingsController.js'
import * as cercle from '../controllers/cercleController.js'

const router = Router()

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { code: 'TOO_MANY_REQUESTS' } })
const password = (field) => body(field).isString().isLength({ min: 8, max: 72 }).withMessage('passwordLength').matches(/\d/).withMessage('passwordDigit')
const profileFields = [
  body('fullName').optional().trim().isLength({ min: 2, max: 120 }).withMessage('fullNameLength'),
  body('phone').optional({ values: 'falsy' }).trim().matches(/^\+?[\d\s]{8,15}$/).withMessage('phoneFormat'),
  body('governorate').optional().isIn(GOVERNORATES).withMessage('governorate'),
  body('preferredLanguage').optional().isIn(LANGUAGES).withMessage('language'),
  body('avatarUrl').optional({ values: 'falsy' }).isURL().withMessage('url'),
]

import * as investmentFlows from '../controllers/investmentController.js'

router.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }))

router.post(
  '/auth/register',
  authLimiter,
  body('email').trim().isEmail().withMessage('email').normalizeEmail({ gmail_remove_dots: false }),
  password('password'),
  body('fullName').trim().isLength({ min: 2, max: 120 }).withMessage('fullNameLength'),
  body('role').isIn(['owner', 'investor']).withMessage('role'),
  body('heardFrom').optional({ values: 'falsy' }).isIn(['social', 'friend', 'university', 'event', 'search', 'other']).withMessage('heardFrom'),
  ...profileFields,
  validate,
  asyncH(auth.register),
)
router.post('/auth/login', authLimiter, body('email').trim().isEmail().withMessage('email').normalizeEmail({ gmail_remove_dots: false }), body('password').isString().notEmpty().withMessage('required'), validate, asyncH(auth.login))
router.get('/auth/me', requireAuth, auth.me)
// Password reset (Phase 4): public routes for the one-time link the admin generates.
const resetToken = param('token').isString().isLength({ min: 20, max: 100 }).withMessage('required')
router.get('/auth/password-reset/:token', authLimiter, resetToken, validate, asyncH(auth.resetInfo))
router.post('/auth/password-reset/:token', authLimiter, resetToken, password('password'), validate, asyncH(auth.resetPassword))

router.patch('/users/me', requireAuth, ...profileFields, body('acceptRules').optional().isBoolean().toBoolean(), validate, asyncH(users.updateMe))
router.patch('/users/me/password', requireAuth, body('currentPassword').isString().notEmpty().withMessage('required'), password('newPassword'), validate, asyncH(users.changePassword))

// ---- identity documents, companies (RNE), files ----
const rneLimiter = rateLimit({ windowMs: 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { code: 'TOO_MANY_REQUESTS' } })
router.get('/me/identity', requireAuth, requireRole('owner', 'investor'), asyncH(verification.myIdentity))
router.post('/me/identity', requireAuth, requireRole('owner', 'investor'), identityUpload, asyncH(verification.uploadIdentity))
router.get('/me/verification', requireAuth, requireRole('owner', 'investor'), asyncH(verification.myVerification))
router.post('/me/verification/instant', requireAuth, requireRole('investor'), asyncH(verification.instantVerify))
router.patch('/me/investor-profile', requireAuth, requireRole('investor'), body('kind').isIn(['individual', 'company']).withMessage('required'), body('company').optional().isObject(), validate, asyncH(verification.updateInvestorProfile))
router.get('/companies/rne-available', requireAuth, requireRole('owner', 'investor'), rneLimiter, asyncH(verification.rneAvailable))
router.get('/admin/files/:id', asyncH(verification.adminFile)) // admin-only check inside: 403 for anyone else, token or not
router.get('/logos/:key', param('key').matches(/^[a-f0-9]{32}\.(png|jpg|webp)$/), validate, asyncH(verification.logo))

// ---- projects, ratings, investors (v3: business data from MySQL) ----
const owner = [requireAuth, requireRole('owner')]
const investor = [requireAuth, requireRole('investor')]
// Phase 3: two admin roles. Every admin route names the action it needs (see services/adminRoles.js).
const adminFor = (action) => [requireAuth, requireAdmin(action)]
const pid = param('id').isString().isLength({ min: 1, max: 24 })
const str = (f, max, min = 1) => body(f).isString().trim().isLength({ min, max }).withMessage('required')

router.get('/stats', asyncH(projects.stats))
router.get('/projects', optionalAuth, asyncH(projects.list))
router.get('/projects/:id', optionalAuth, pid, validate, asyncH(projects.get))
router.post(
  '/projects', ...owner,
  str('name', 120, 2), str('pitch', 2000, 10), str('problem', 2000), str('solution', 2000), str('useOfFunds', 2000),
  body('tagline').optional().isString().isLength({ max: 160 }),
  body('sector').isString().isLength({ min: 2, max: 30 }), body('governorate').isIn(GOVERNORATES).withMessage('governorate'), body('stage').isString().isLength({ min: 2, max: 30 }),
  body('amountNeeded').isInt({ min: 1000, max: 100000000 }).withMessage('amount').toInt(),
  body('rne').optional({ values: 'falsy' }).isString().isLength({ max: 12 }),
  body('revenueSharePct').optional().isInt({ min: 6, max: 12 }).withMessage('sharePct').toInt(),
  body('company').isObject().withMessage('required'),
  body('team').optional().isArray({ max: 10 }),
  body('logoDataUrl').optional({ values: 'null' }).isString().isLength({ max: 700000 }).matches(/^data:image\/(png|jpeg|webp);base64,/).withMessage('logo'),
  validate, asyncH(projects.launch),
)
router.post('/projects/:id/submit', ...owner, pid, validate, asyncH(projects.submit))
router.patch('/projects/:id', ...owner, pid, validate, asyncH(projects.resubmit))
// Proof that the project exists (photo, quote or invoice): private files, required before the review starts.
router.post('/projects/:id/proofs', ...owner, pid, proofUpload, body('kind').isIn(['photo', 'quote', 'invoice']).withMessage('proofKind'), validate, asyncH(projects.addProof))
router.delete('/projects/:id/proofs/:proofId', ...owner, pid, param('proofId').isInt(), validate, asyncH(projects.removeProof))
router.post('/projects/:id/like', requireAuth, pid, validate, asyncH(projects.toggleLike))
router.post('/projects/:id/report', requireAuth, pid, body('reason').isIn(['fraud', 'misleading', 'inappropriate', 'duplicate', 'other']).withMessage('reason'), body('details').optional().isString().isLength({ max: 1000 }), validate, asyncH(projects.report))
router.post('/projects/:id/rating', ...investor, requireVerified, pid, body('stars').isInt({ min: 0, max: 5 }).toInt(), body('comment').optional({ values: 'null' }).isString().isLength({ max: 1000 }), validate, asyncH(projects.rate))
router.get('/ratings/mine', ...investor, asyncH(projects.myRatings))
router.get('/ratings/received', requireAuth, requireRole('owner', 'admin'), asyncH(projects.received))

router.get('/investors', asyncH(social.investors))
router.get('/investors/me/portfolio', ...investor, asyncH(projects.portfolio))
router.get('/investors/me/top5', ...investor, asyncH(projects.top5))
router.get('/investors/me/payouts', ...investor, asyncH(share.mine))
router.get('/investors/:id', param('id').isInt(), validate, asyncH(social.investor))

router.get('/interests', requireAuth, asyncH(social.listInterests))
router.post('/interests', ...investor, requireVerified, body('projectId').isString().isLength({ min: 1, max: 24 }), body('message').optional().isString().isLength({ max: 1000 }), validate, asyncH(social.expressInterest))
router.patch('/interests/:id', ...owner, param('id').isInt(), body('accept').isBoolean().toBoolean(), validate, asyncH(social.respondInterest))

router.get('/conversations', requireAuth, requireRole('owner', 'investor'), asyncH(social.listConversations))
router.get('/conversations/:id', requireAuth, requireRole('owner', 'investor'), param('id').isInt(), validate, asyncH(social.getConversation))
router.post('/conversations/:id/messages', requireAuth, requireRole('owner', 'investor'), requireVerified, param('id').isInt(), str('text', 4000), validate, asyncH(social.sendMessage))

router.get('/notifications', requireAuth, asyncH(social.notifications))
router.post('/notifications/read-all', requireAuth, asyncH(social.readAllNotifications))

router.patch('/admin/projects/:id/status', ...adminFor('verify'), pid, body('status').isIn(['in_review', 'approved', 'changes_requested', 'rejected']).withMessage('status'), body('reason').optional().isString().isLength({ max: 1000 }), body('requestedChanges').optional().isArray({ max: 20 }), validate, asyncH(projects.moderate))
router.get('/admin/reports', ...adminFor('verify'), asyncH(projects.reports))
router.patch('/admin/reports/:id', ...adminFor('verify'), param('id').isInt(), body('status').isIn(['open', 'dismissed', 'resolved', 'hidden']).withMessage('status'), validate, asyncH(projects.setReportStatus))

// ---- payments (demo card) and investments ----
const payLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { code: 'TOO_MANY_REQUESTS' } })
router.get('/pricing', payments.pricing)
router.post('/payments', requireAuth, requireRole('owner', 'investor'), payLimiter, body('purpose').isIn(['plan', 'projectFee', 'verification', 'cercle']).withMessage('purpose'), body('plan').optional().isIn(PLANS), body('projectId').optional().isString().isLength({ max: 24 }), validate, asyncH(payments.create))
router.get('/payments/mine', requireAuth, asyncH(payments.mine))
router.get('/payments/:id/verify', requireAuth, payLimiter, param('id').isInt(), validate, asyncH(payments.verifyOne))
router.post('/payments/:id/pay', requireAuth, requireRole('owner', 'investor'), payLimiter, param('id').isInt(), body('number').isString().isLength({ max: 30 }), body('expiry').isString().isLength({ max: 7 }), body('cvc').isString().isLength({ max: 4 }), body('name').isString().isLength({ max: 120 }), validate, asyncH(payments.payWithCard))
router.get('/admin/payments', ...adminFor('money'), query('status').optional().isIn(['pending', 'success', 'failed', 'refunded', 'partially_refunded', 'refund_due']), validate, asyncH(payments.adminList))
router.patch(
  '/admin/payments/:id/refunded', ...adminFor('money'), settlementUpload,
  param('id').isInt(), body('note').optional({ values: 'falsy' }).isString().isLength({ max: 500 }), body('reference').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }),
  validate, asyncH(payments.markRefunded),
)
router.get('/investments', requireAuth, requireRole('owner', 'investor'), asyncH(payments.myInvestments))
router.post('/investments', requireAuth, requireRole('investor'), requireVerified, body('projectId').isString().isLength({ min: 1, max: 24 }), body('amount').isFloat({ min: 100, max: 100000000 }), validate, asyncH(investmentFlows.start)) // riskAccepted: the controller answers RISK_NOT_ACCEPTED
router.delete('/investments/:id', requireAuth, requireRole('investor'), param('id').isInt(), validate, asyncH(investmentFlows.retract))
router.post('/investments/:id/dispute', requireAuth, requireRole('investor'), param('id').isInt(), body('reason').isString().isLength({ min: 5, max: 1000 }), validate, asyncH(investmentFlows.dispute))
router.get('/me/cards', requireAuth, asyncH(investmentFlows.myCards))
// The Circle (Phase 3): big investors, large projects (>= 50 000 TND), 650 TND per year, 10 new members per quarter.
router.get('/me/cercle', ...investor, asyncH(cercle.mine))
router.post('/me/cercle/request', ...investor, requireVerified, asyncH(cercle.request))
router.patch('/investments/:id/confirm', requireAuth, requireRole('owner'), requireVerified, param('id').isInt(), validate, asyncH(payments.confirmInvestment))

// ---- revenue sharing (§11): one declaration per month with its document, split server-side ----
router.post(
  '/projects/:id/revenue', ...owner, pid, revenueUpload,
  body('month').matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('month'), body('revenue').isInt({ min: 0, max: 100000000 }).withMessage('revenue').toInt(),
  validate, asyncH(share.declare),
)
router.get('/projects/:id/share', requireAuth, requireRole('owner', 'admin'), pid, validate, asyncH(share.show))
router.get('/admin/revenue-declarations', ...adminFor('money'), asyncH(share.adminList))
router.patch(
  '/admin/revenue-declarations/:id', ...adminFor('money'), param('id').isInt(),
  body('status').isIn(['flagged', 'cleared']).withMessage('status'),
  body('note').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  validate, asyncH(share.adminFlag),
)
router.get('/admin/revenue-declarations/:id/document', ...adminFor('money'), param('id').isInt(), validate, asyncH(share.adminDocument))

// ---- my data, account deletion, insights ----
router.get('/me/export', requireAuth, asyncH(account.exportMine))
router.delete('/me', requireAuth, body('confirmEmail').isString().isLength({ max: 190 }), validate, asyncH(account.deleteMine))
router.get('/admin/insights', ...adminFor('insights'), asyncH(insights))
router.get('/admin/dashboard', ...adminFor('dashboard'), asyncH(dashboard))
router.get('/admin/money', ...adminFor('money'), asyncH(money.money))
router.get('/admin/cercle', ...adminFor('money'), asyncH(cercle.adminList))
router.patch(
  '/admin/cercle/:id', ...adminFor('money'), param('id').isInt(),
  body('status').isIn(['approved', 'rejected']).withMessage('status'), body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
  validate, asyncH(cercle.adminDecide),
)
router.post(
  '/admin/money/releases/:projectId', ...adminFor('money'),
  param('projectId').isString().isLength({ min: 1, max: 24 }), body('stage').isIn(['first', 'second']).withMessage('stage'),
  validate, asyncH(money.approveRelease),
)
router.get('/admin/proofs/:id', ...adminFor('verify'), param('id').isInt(), validate, asyncH(room.proofFile))
router.get('/admin/settings', ...adminFor('settings'), asyncH(settings.show))
router.put('/admin/settings/:key', ...adminFor('settings'), param('key').isString().isLength({ max: 30 }), body('value').exists(), body('effectiveAt').optional({ values: 'null' }).isISO8601(), body('note').optional().isString().isLength({ max: 500 }), validate, asyncH(settings.update))

// ---- admin Verification Room ----
const adminGuard = [requireAuth, requireAdmin('verify')] // verification room, RNE, ratings, conflicts, files, proofs
router.get('/admin/verifications', ...adminGuard, query('tab').optional().isIn(room.TABS), query('q').optional().isString().isLength({ max: 120 }), validate, asyncH(room.list))
router.get('/admin/verifications/counts', ...adminGuard, asyncH(room.counts))
router.get('/admin/verifications/users/:id', ...adminGuard, param('id').isInt(), validate, asyncH(room.userCase))
router.get('/admin/verifications/projects/:id', ...adminGuard, param('id').isString().isLength({ max: 24 }), validate, asyncH(room.projectCase))
const decision = [body('note').optional().isString().isLength({ max: 1000 }), body('requestedChanges').optional({ values: 'null' }).isArray({ max: 20 }), body('checklist').optional({ values: 'null' }).isObject()]
router.post('/admin/verifications/users/:id/decision', ...adminGuard, param('id').isInt(), body('status').isIn(['verified', 'changes_requested', 'rejected']).withMessage('status'), ...decision, validate, asyncH(room.decideUser))
router.post('/admin/verifications/projects/:id/decision', ...adminGuard, param('id').isString().isLength({ max: 24 }), body('status').isIn(['approved', 'changes_requested', 'rejected']).withMessage('status'), ...decision, validate, asyncH(room.decideProject))
router.patch('/admin/verifications/projects/:id/dossier', ...adminGuard, param('id').isString().isLength({ max: 24 }), body('clarity').isInt({ min: 0, max: 25 }), body('market').isInt({ min: 0, max: 25 }), body('figures').isInt({ min: 0, max: 25 }), body('team').isInt({ min: 0, max: 25 }), validate, asyncH(room.setDossier))
router.patch('/admin/companies/:id/rne', ...adminGuard, param('id').isInt(), body('rneStatus').isIn(['not_checked', 'verified', 'mismatch', 'not_found', 'struck_off']).withMessage('status'), body('rneNote').optional().isString().isLength({ max: 1000 }), validate, asyncH(room.setRneStatus))
router.patch('/admin/ratings/:id', ...adminGuard, param('id').isInt(), body('status').isIn(['approved', 'rejected']).withMessage('status'), body('reason').optional().isString().isLength({ max: 500 }), validate, asyncH(room.moderateRating))
router.patch('/admin/rne-conflicts/:id', ...adminGuard, param('id').isInt(), body('status').isIn(['dismissed', 'resolved']).withMessage('status'), body('note').optional().isString().isLength({ max: 500 }), validate, asyncH(room.setConflictStatus))

// ---- settlements and receipts (step 3): transfer reference + proof, receipt for the investor ----
router.get('/admin/payouts', ...adminFor('money'), query('status').optional().isIn(['due', 'paid', 'all']), validate, asyncH(settle.listPayouts))
router.patch(
  '/admin/payouts/:id/paid', ...adminFor('money'), settlementUpload, param('id').isInt(),
  body('reference').isString().trim().isLength({ min: 2, max: 60 }).withMessage('required'),
  body('note').optional({ values: 'falsy' }).isString().isLength({ max: 500 }),
  validate, asyncH(settle.settlePayout),
)
router.get('/admin/payouts/:id/proof', ...adminFor('money'), param('id').isInt(), validate, asyncH(settle.payoutProof))
router.get('/admin/payments/:id/proof', ...adminFor('money'), param('id').isInt(), validate, asyncH(settle.paymentProof))
router.get('/payouts/:id/receipt', requireAuth, param('id').isInt(), validate, asyncH(settle.payoutReceipt))
router.get('/payments/:id/receipt', requireAuth, param('id').isInt(), validate, asyncH(settle.paymentReceipt))

// ---- refund demands: the user writes why, the server fixes the amount, the admin answers ----
const asker = [requireAuth, requireRole('owner', 'investor')]
router.get('/refund-requests/summary', ...asker, asyncH(refunds.summary))
router.get('/refund-requests/mine', ...asker, asyncH(refunds.mine))
router.post(
  '/refund-requests', ...asker,
  body('reason').isString().trim().isLength({ min: 10, max: 1000 }).withMessage('required'),
  validate, asyncH(refunds.create),
)
router.get('/admin/refund-requests', ...adminFor('money'), query('status').optional().isIn(['pending', 'approved', 'rejected', 'paid']), validate, asyncH(refunds.adminList))
router.patch(
  '/admin/refund-requests/:id', ...adminFor('money'), param('id').isInt(),
  body('status').isIn(['approved', 'rejected']).withMessage('status'),
  body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
  validate, asyncH(refunds.decide),
)
router.patch(
  '/admin/refund-requests/:id/paid', ...adminFor('money'), settlementUpload, param('id').isInt(),
  body('reference').isString().trim().isLength({ min: 2, max: 60 }).withMessage('required'),
  body('note').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
  validate, asyncH(refunds.settle),
)

router.get('/admin/users', ...adminFor('readUsers'), query('role').optional().isIn(ROLES), validate, asyncH(admin.listUsers))
router.get('/admin/users/:id', ...adminFor('readUsers'), param('id').isInt(), validate, asyncH(admin.getUser))
router.patch('/admin/users/:id/verification', ...adminFor('verify'), param('id').isInt(), body('status').isIn(['verified', 'changes_requested', 'rejected']).withMessage('status'), body('note').optional().isString().isLength({ max: 1000 }), body('requestedChanges').optional().isArray({ max: 20 }), validate, asyncH(admin.decideUser))
router.patch('/admin/users/:id/verify', ...adminFor('verify'), param('id').isInt(), body('isVerified').optional().isBoolean().toBoolean(), validate, asyncH(admin.verifyUser))
router.post('/admin/users/:id/password-reset-link', ...adminFor('users'), param('id').isInt(), validate, asyncH(admin.passwordResetLink))

export default router
