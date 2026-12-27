// Admin settings (§9 Réglages): prices, caps, commissions, fee tiers, Cercle values and the delays/rules.
// pricing.js stays the compiled default; the admin's changes are append-only rows in app_settings and are applied
// into the live objects those modules already export, so every consumer keeps reading one source.
// A change only matters for what is decided next: a project keeps the fee and the commission frozen at its approval.
// ponytail: the live objects are mutated in place; pass a settings object explicitly if a second process ever needs
// different values per tenant.
import { sequelize, AppSetting, AuditLog, User } from '../models/index.js'
import { PLANS, INVESTOR_PLANS, FEE_TIERS, CERCLE, DELAYS, RESERVE, MAX_PER_PROJECT_PCT, MIN_INVEST_TND } from './pricing.js'

export const BLOCKS = ['investorPlans', 'ownerPlans', 'feeTiers', 'cercle', 'rules']

const OWNER_DEFAULT = PLANS.map((p) => ({ ...p }))
const INVESTOR_DEFAULT = INVESTOR_PLANS.map((p) => ({ ...p }))
const TIERS_DEFAULT = FEE_TIERS.map((t) => ({ ...t }))
const CERCLE_DEFAULT = { ...CERCLE }
const DELAYS_DEFAULT = { ...DELAYS }
const RESERVE_DEFAULT = { ...RESERVE }

const clone = (v) => JSON.parse(JSON.stringify(v))

/** The compiled defaults, cloned so a later mutation never rewrites the source of truth. */
export const DEFAULTS = () => ({
  investorPlans: INVESTOR_DEFAULT.map((p) => ({ id: p.id, price: p.price, maxPerInvest: p.maxPerInvest, maxTotal: p.maxTotal, maxProjects: p.maxProjects })),
  ownerPlans: OWNER_DEFAULT.map((p) => ({ id: p.id, price: p.price, commissionPct: p.commissionPct })),
  feeTiers: TIERS_DEFAULT.map((t) => ({ upToTnd: t.upToTnd, feeTnd: t.feeMillimes / 1000 })),
  cercle: { contributionTnd: CERCLE_DEFAULT.contributionMillimes / 1000, newPerQuarter: CERCLE_DEFAULT.newPerQuarter, envergureMinTnd: CERCLE_DEFAULT.envergureMinTnd, minTicketEnvergure: CERCLE_DEFAULT.minTicketEnvergure, minTotalInvestedTnd: CERCLE_DEFAULT.minTotalInvestedTnd },
  rules: {
    collectionDays: DELAYS_DEFAULT.collectionDays, retractionHours: DELAYS_DEFAULT.retractionHours, contestHours: DELAYS_DEFAULT.contestHours,
    secondHalfDays: DELAYS_DEFAULT.secondHalfDays, reservePct: RESERVE_DEFAULT.pct, smallTicketMax: RESERVE_DEFAULT.smallTicketMax,
    maxPerProjectPct: MAX_PER_PROJECT_PCT, minInvestTnd: MIN_INVEST_TND,
  },
})

/** Latest row per block already in force, replacing the default for that block. Pure. */
export function mergeSettings(rows, defaults, now = new Date()) {
  const out = clone(defaults)
  for (const block of BLOCKS) {
    const applied = (rows || [])
      .filter((r) => r.key === block && new Date(r.effectiveAt) <= now)
      .sort((a, b) => new Date(b.effectiveAt) - new Date(a.effectiveAt) || b.id - a.id)[0]
    if (!applied) continue
    out[block] = Array.isArray(applied.value) ? clone(applied.value) : { ...out[block], ...clone(applied.value) }
  }
  return out
}

const isInt = (v) => Number.isInteger(Number(v)) && Number(v) >= 0

/** Per-block validation: a list of field errors, empty when the value is acceptable. */
export function validateSetting(key, value) {
  const bad = (field) => ({ [field]: 'invalid' })
  if (!BLOCKS.includes(key)) return bad('key')
  if (!value || typeof value !== 'object') return bad('value')
  if (key === 'investorPlans') {
    if (!Array.isArray(value) || value.length !== INVESTOR_DEFAULT.length) return bad('investorPlans')
    for (const p of value) {
      if (!INVESTOR_DEFAULT.some((d) => d.id === p.id)) return bad('investorPlans.id')
      if (!isInt(p.price) || !isInt(p.maxPerInvest) || !isInt(p.maxTotal)) return bad('investorPlans.numbers')
      if (Number(p.maxPerInvest) > Number(p.maxTotal)) return bad('investorPlans.caps')
      if (p.maxProjects !== null && !isInt(p.maxProjects)) return bad('investorPlans.maxProjects')
    }
  }
  if (key === 'ownerPlans') {
    if (!Array.isArray(value) || value.length !== OWNER_DEFAULT.length) return bad('ownerPlans')
    for (const p of value) {
      if (!OWNER_DEFAULT.some((d) => d.id === p.id)) return bad('ownerPlans.id')
      if (!isInt(p.price)) return bad('ownerPlans.price')
      if (!isInt(p.commissionPct) || Number(p.commissionPct) > 100) return bad('ownerPlans.commissionPct')
    }
  }
  if (key === 'feeTiers') {
    if (!Array.isArray(value) || value.length !== TIERS_DEFAULT.length) return bad('feeTiers')
    if (!value.every((t) => isInt(t.feeTnd))) return bad('feeTiers.feeTnd')
    const caps = value.slice(0, -1).map((t) => Number(t.upToTnd))
    if (!caps.every((c) => Number.isInteger(c) && c > 0) || caps.some((c, i) => i && c <= caps[i - 1])) return bad('feeTiers.upToTnd')
    if (value[value.length - 1].upToTnd !== null) return bad('feeTiers.upToTnd')
  }
  if (key === 'cercle') {
    for (const f of ['contributionTnd', 'newPerQuarter', 'envergureMinTnd', 'minTicketEnvergure', 'minTotalInvestedTnd']) if (!isInt(value[f])) return bad(`cercle.${f}`)
    if (Number(value.minTicketEnvergure) > Number(value.envergureMinTnd)) return bad('cercle.minTicketEnvergure')
  }
  if (key === 'rules') {
    for (const f of ['collectionDays', 'retractionHours', 'contestHours', 'secondHalfDays', 'reservePct', 'smallTicketMax', 'maxPerProjectPct', 'minInvestTnd']) {
      if (!isInt(value[f])) return bad(`rules.${f}`)
    }
    if (Number(value.reservePct) > 100 || Number(value.maxPerProjectPct) > 100 || Number(value.maxPerProjectPct) < 1) return bad('rules.pct')
    if (Number(value.contestHours) < Number(value.retractionHours)) return bad('rules.hours')
  }
  return {}
}

let current = null

/** The values in force right now (defaults until the first load). */
export const settings = () => current || DEFAULTS()

/** Write a merged settings object into the live pricing objects every module already reads. */
export function applySettings(values) {
  current = values
  for (const plan of values.ownerPlans) {
    const live = PLANS.find((p) => p.id === plan.id)
    if (live) Object.assign(live, { price: Number(plan.price), commissionPct: Number(plan.commissionPct) })
  }
  for (const plan of values.investorPlans) {
    const live = INVESTOR_PLANS.find((p) => p.id === plan.id)
    if (live) Object.assign(live, { price: Number(plan.price), maxPerInvest: Number(plan.maxPerInvest), maxTotal: Number(plan.maxTotal), maxProjects: plan.maxProjects === null ? null : Number(plan.maxProjects) })
  }
  values.feeTiers.forEach((tier, i) => {
    if (FEE_TIERS[i]) Object.assign(FEE_TIERS[i], { upToTnd: tier.upToTnd === null ? null : Number(tier.upToTnd), feeMillimes: Math.round(Number(tier.feeTnd) * 1000) })
  })
  Object.assign(CERCLE, {
    contributionMillimes: Math.round(Number(values.cercle.contributionTnd) * 1000),
    newPerQuarter: Number(values.cercle.newPerQuarter),
    envergureMinTnd: Number(values.cercle.envergureMinTnd),
    minTicketEnvergure: Number(values.cercle.minTicketEnvergure),
    minTotalInvestedTnd: Number(values.cercle.minTotalInvestedTnd),
  })
  // ponytail: the retraction and contest windows are recomputed from these delays on every read, so shortening a
  // delay also shortens the window still open on tickets already funded. Freeze the deadline on the ticket instead
  // if the rule ever has to apply to new tickets only.
  Object.assign(DELAYS, {
    collectionDays: Number(values.rules.collectionDays), retractionHours: Number(values.rules.retractionHours),
    contestHours: Number(values.rules.contestHours), secondHalfDays: Number(values.rules.secondHalfDays),
  })
  Object.assign(RESERVE, { pct: Number(values.rules.reservePct), smallTicketMax: Number(values.rules.smallTicketMax) })
  return values
}

/** Load the rows and apply what is in force. Called at boot and after every save. */
export async function loadSettings(now = new Date()) {
  const rows = await AppSetting.findAll({ order: [['id', 'DESC']], raw: true })
  return applySettings(mergeSettings(rows, DEFAULTS(), now))
}

/** One decision row per change: nothing is edited, the newest row in force wins. */
export async function saveSetting({ key, value, effectiveAt, actorId, note = '' }) {
  const errors = validateSetting(key, value)
  if (Object.keys(errors).length) return { ok: false, errors }
  const at = effectiveAt ? new Date(effectiveAt) : new Date()
  const row = await sequelize.transaction(async (transaction) => {
    const created = await AppSetting.create({ key, value, effectiveAt: at, createdBy: actorId, note: note.trim() || null }, { transaction })
    await AuditLog.create({ actorId, action: 'settings.updated', subjectType: 'setting', subjectId: String(created.id), meta: { key, value, effectiveAt: at }, at: new Date() }, { transaction })
    return created
  })
  if (at <= new Date()) await loadSettings()
  return { ok: true, setting: row }
}

/** Effective blocks, future-dated changes and the append-only history, for the admin page. */
export async function readSettings(now = new Date()) {
  const rows = await AppSetting.findAll({ order: [['id', 'DESC']], raw: true })
  const actors = await User.findAll({ where: { id: [...new Set(rows.map((r) => r.createdBy).filter(Boolean))] }, attributes: ['id', 'fullName'], raw: true })
  const nameOf = Object.fromEntries(actors.map((a) => [a.id, a.fullName]))
  return {
    effective: mergeSettings(rows, DEFAULTS(), now),
    pending: rows.filter((r) => new Date(r.effectiveAt) > now).map((r) => ({ id: r.id, key: r.key, value: r.value, effectiveAt: r.effectiveAt, by: nameOf[r.createdBy] || null })),
    history: rows.map((r) => ({ id: r.id, key: r.key, value: r.value, effectiveAt: r.effectiveAt, createdAt: r.createdAt, note: r.note, by: nameOf[r.createdBy] || null, applied: new Date(r.effectiveAt) <= now })),
    defaults: DEFAULTS(),
  }
}
