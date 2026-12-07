import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, Minus, Sparkles } from 'lucide-react'
import { plansFor, MIN_INVEST_TND } from '../services/planService'
import { formatTND } from '../services/format'

const FINISH = {
  basic: 'bg-sand-200 text-sand-900',
  pro: 'bg-azure-700 text-white',
  proplus: 'bg-gradient-to-r from-azure-700 to-azure-900 text-white ring-1 ring-ice-300/60',
}

/** Plan badge finishes: Basic = mist, Pro = azure, Pro+ = deep cobalt with an ice edge and a khatam star. */
export function PlanBadge({ plan = 'basic', role = 'owner', className = '' }) {
  const { t } = useTranslation()
  return (
    <span className={`pill ${FINISH[plan]} ${className}`}>
      {plan === 'proplus' && (
        <svg viewBox="-4 -4 8 8" className="h-3 w-3 fill-ice-300" aria-hidden="true">
          <rect x="-2.6" y="-2.6" width="5.2" height="5.2" />
          <rect x="-2.6" y="-2.6" width="5.2" height="5.2" transform="rotate(45)" />
        </svg>
      )}
      {role === 'investor' ? t(`ui.plans.investor.${plan}.name`) : t(`ui.plans.${plan}.name`)}
    </span>
  )
}

// Owner plans: a lower commission on funds raised, more dossiers reviewed at once, better statistics (§7).
const OWNER_FEATURES = [
  ['commission', (p, t) => t('ui.plans.features.commission', { value: p.commissionPct })],
  ['reviewSlots', (p, t) => t('ui.plans.features.reviewSlots', { value: p.reviewSlots || t('ui.plans.unlimited') })],
  ['stats', (p, t) => t(`ui.plans.features.stats.${p.stats}`)],
  ['newsletter'],
]

// Investor plans only set the amounts (§1): every investor sees every project.
const INVESTOR_FEATURES = [
  ['minInvest', (p, t) => t('ui.plans.features.minInvest', { amount: formatTND(MIN_INVEST_TND) })],
  ['maxPerInvest', (p, t) => t('ui.plans.features.maxPerInvest', { amount: formatTND(p.maxPerInvest) })],
  ['maxTotal', (p, t) => t('ui.plans.features.maxTotal', { amount: formatTND(p.maxTotal) })],
  ['projects', (p, t) => t('ui.plans.features.projects', { value: p.maxProjects || t('ui.plans.unlimited') })],
  ['alerts'],
  ['analytics'],
]

/**
 * The 3 subscription cards, shared by /pricing, the owner home and the Atelier.
 * currentPlan highlights the user's plan; onSelect(planId) turns buttons into "Upgrade" actions.
 */
export default function PlanCards({ currentPlan, onSelect, busy, role = 'owner' }) {
  const { t } = useTranslation()
  const plans = plansFor(role)
  const features = role === 'investor' ? INVESTOR_FEATURES : OWNER_FEATURES
  const order = plans.map((p) => p.id)
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 pt-3 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
      {plans.map((plan) => {
        const current = plan.id === currentPlan
        const lower = currentPlan && order.indexOf(plan.id) < order.indexOf(currentPlan)
        return (
          <article data-tilt
            key={plan.id}
            className={`relative flex w-[82%] shrink-0 snap-center flex-col rounded-3xl border p-6 sm:w-[60%] md:w-auto ${
              plan.id === 'proplus' ? 'cta-aurora accent-edge border-transparent text-white on-dark' : current ? 'border-azure-600 bg-white ring-2 ring-azure-600' : 'border-white/80 bg-white'
            }`}
          >
            {plan.popular && (
              <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-ice-500 px-3 py-1 text-xs font-semibold text-white shadow-glow-ice">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {t('ui.plans.popular')}
              </span>
            )}
            <div className="flex items-center justify-between gap-2">
              <PlanBadge plan={plan.id} />
              {current && <span className={`text-xs font-semibold ${plan.id === 'proplus' ? 'text-white' : 'text-azure-700'}`}>{t('ui.plans.current')}</span>}
            </div>
            <p className={`mt-4 text-sm ${plan.id === 'proplus' ? 'text-white/85' : 'text-ink-600'}`}>{t(role === 'investor' ? `ui.plans.investor.${plan.id}.pitch` : `ui.plans.${plan.id}.pitch`)}</p>
            <p className="mt-4 flex items-baseline gap-1">
              <span className={`text-4xl font-bold tabular-nums ${plan.id === 'proplus' ? 'text-white' : 'text-ink-900'}`}>{plan.price ? formatTND(plan.price) : t('ui.plans.free')}</span>
              {plan.price > 0 && <span className={`text-sm ${plan.id === 'proplus' ? 'text-white/80' : 'text-ink-600'}`}>{t('ui.plans.month')}</span>}
            </p>
            <ul className="mt-5 flex-1 space-y-2.5 text-sm">
              {features.map(([key, render]) => {
                const label = render ? render(plan, t) : t(`ui.plans.features.${key}`)
                const on = Boolean(label)
                return (
                  <li key={key} className={`flex items-start gap-2.5 ${on ? '' : plan.id === 'proplus' ? 'text-white/60' : 'text-ink-400'}`}>
                    {on ? <Check className={`mt-0.5 h-4 w-4 shrink-0 ${plan.id === 'proplus' ? 'text-white' : 'text-azure-600'}`} aria-hidden /> : <Minus className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
                    <span>
                      {label || t(`ui.plans.features.${key}`)}
                      {!on && <span className="sr-only"> — {t('ui.plans.notIncluded')}</span>}
                    </span>
                  </li>
                )
              })}
            </ul>
            <div className="mt-6">
              {onSelect ? (
                <button
                  type="button"
                  disabled={current || lower || busy}
                  onClick={() => onSelect(plan.id)}
                  className={`w-full ${current ? 'btn-outline' : plan.id === 'proplus' ? 'btn bg-white text-azure-900 hover:bg-azure-50' : 'btn-owner'}`}
                >
                  {current ? t('ui.plans.current') : lower ? t('ui.plans.included') : t('ui.plans.upgrade')}
                </button>
              ) : (
                <Link to={`/signup/${role}`} className={`w-full ${plan.id === 'proplus' ? 'btn bg-white text-azure-900 hover:bg-azure-50' : plan.popular ? 'btn-owner' : 'btn-outline'}`}>
                  {t('ui.plans.choose')}
                </Link>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
