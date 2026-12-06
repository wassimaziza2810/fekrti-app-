import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, FolderSearch, Percent, Wallet } from 'lucide-react'
import PlanCards, { PlanBadge } from '../Plans'
import { usePlanSelect } from '../owner/usePlanSelect'
import { effectivePlan, investorLimits } from '../../services/planService'
import { interestService } from '../../services/interestService'
import { paymentService } from '../../services/paymentService'
import { useAsync } from '../ui'
import { formatDate, formatTND } from '../../services/format'

/** A small bar under a limit: green until it is full, then terracotta. */
function Usage({ used, max }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100" role="presentation">
      <div className={`h-full rounded-full ${pct >= 100 ? 'bg-terracotta-500' : 'bg-emerald-600'}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/**
 * The investor's subscription: what the current plan allows (projects reached, total invested, offers discount,
 * verification) and the three plans to switch. Shown on the investor home and in the portfolio.
 */
export default function InvestorPlan({ user, showCards = true }) {
  const { t } = useTranslation()
  const { select, busy } = usePlanSelect('investor')
  const plan = investorLimits(user)
  const interests = useAsync(() => interestService.forOwner(), [user.id])
  const investments = useAsync(() => paymentService.investments(), [user.id])
  const reached = interests.data?.filter((i) => i.status !== 'declined').length || 0
  const invested = investments.data?.reduce((sum, i) => sum + Number(i.amount || 0), 0) || 0

  const verify = !plan.instantVerification
    ? t('investor.plan.verificationStandard')
    : plan.verificationFee
      ? t('investor.plan.verificationPaid', { amount: formatTND(plan.verificationFee) })
      : t('investor.plan.verificationFree')

  const stat = (icon, label, value, used, max) => {
    const Icon = icon
    return (
      <div className="rounded-2xl border border-ink-100 bg-white p-4">
        <dt className="flex items-center gap-2 text-sm text-ink-600">
          <Icon className="h-4 w-4 shrink-0 text-navy-800" aria-hidden />
          {label}
        </dt>
        <dd className="mt-1 text-lg font-semibold tabular-nums text-navy-900">{value}</dd>
        {max != null && <Usage used={used} max={max} />}
      </div>
    )
  }

  return (
    <section id="plans" aria-labelledby="investor-plan-title" className="scroll-mt-20">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="investor-plan-title" className="text-2xl md:text-3xl">{t('investor.plan.title')}</h2>
        <PlanBadge plan={plan.id} />
      </div>
      <p className="mt-1 text-sm text-ink-600">{t('investor.plan.text')}</p>
      {user.planExpiresAt && plan.id !== 'basic' && (
        <p className="mt-2 inline-flex rounded-xl bg-sand-100 px-3 py-2 text-sm text-sand-900">{t('investor.plan.expires', { date: formatDate(user.planExpiresAt) })}</p>
      )}

      <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stat(FolderSearch, t('investor.plan.projects'), t('investor.plan.projectsValue', { used: reached, max: plan.maxProjects }), reached, plan.maxProjects)}
        {stat(Wallet, t('investor.plan.invested'), t('investor.plan.investedValue', { used: formatTND(invested), max: formatTND(plan.maxInvest) }), invested, plan.maxInvest)}
        <div className="rounded-2xl border border-ink-100 bg-white p-4">
          <dt className="flex items-center gap-2 text-sm text-ink-600">
            <Percent className="h-4 w-4 shrink-0 text-navy-800" aria-hidden />
            {t('investor.plan.offers')}
          </dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-navy-900">{plan.offersDiscount ? `−${plan.offersDiscount}%` : t('investor.plan.offersNone')}</dd>
        </div>
        <div className="rounded-2xl border border-ink-100 bg-white p-4">
          <dt className="flex items-center gap-2 text-sm text-ink-600">
            <BadgeCheck className="h-4 w-4 shrink-0 text-navy-800" aria-hidden />
            {t('investor.plan.verification')}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-navy-900">{verify}</dd>
        </div>
      </dl>

      {showCards ? (
        <div className="mt-8">
          <h3 className="mb-1 text-lg">{t('investor.plan.choose')}</h3>
          <PlanCards role="investor" currentPlan={effectivePlan(user)} onSelect={select} busy={busy} />
        </div>
      ) : (
        <Link to="/investor#plans" className="btn-outline mt-5">{t('investor.plan.seePlans')}</Link>
      )}
    </section>
  )
}
