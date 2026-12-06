import { useTranslation } from 'react-i18next'
import { Check, Minus, RotateCcw, CreditCard } from 'lucide-react'
import PlanCards, { PlanBadge } from '../../components/Plans'
import { usePageTitle } from '../../components/public/shared'
import { PLANS, INVESTOR_PLANS, FEE_MIN_TND, FUNDING_WINDOW_DAYS } from '../../services/planService'
import FeeReceipt from '../../components/FeeReceipt'

const EXAMPLE = 300000 // TND asked, for the worked example
import { formatTND } from '../../services/format'

const ROWS = ['discount', 'ranking', 'newsletter', 'noAds', 'offers']

const yesNo = (on, t) =>
  on ? (
    <><Check className="mx-auto h-5 w-5 text-emerald-600" aria-hidden /><span className="sr-only">{t('public.pricing.yes')}</span></>
  ) : (
    <><Minus className="mx-auto h-5 w-5 text-ink-300" aria-hidden /><span className="sr-only">{t('public.pricing.no')}</span></>
  )

// Investor plan comparison: projects reachable, total investable, offers discount, verification speed.
const INVESTOR_ROWS = {
  projects: (p) => <span className="font-semibold tabular-nums">{p.maxProjects}</span>,
  maxInvest: (p) => <span className="font-semibold tabular-nums">{formatTND(p.maxInvest)}</span>,
  offersDiscount: (p, t) => (p.offersDiscount ? <span className="font-semibold tabular-nums">−{p.offersDiscount}%</span> : yesNo(false, t)),
  verification: (p, t) =>
    !p.instantVerification
      ? yesNo(false, t)
      : <span className="font-medium">{t(p.verificationFee ? 'public.pricing.investor.verificationPaid' : 'public.pricing.investor.verificationFree', { amount: formatTND(p.verificationFee) })}</span>,
  newsletter: (p, t) => yesNo(p.newsletter, t),
}

export default function Pricing() {
  const { t } = useTranslation()
  usePageTitle(t('pages.pricing.title'))

  const cell = (plan, key) => {
    if (key === 'discount') return <span className="font-semibold tabular-nums">−{plan.discount}%</span>
    if (key === 'ranking') return <span className="font-semibold tabular-nums">{t('public.pricing.topN', { value: plan.topRank })}</span>
    return yesNo(plan[key], t)
  }

  return (
    <>
      <section className="bg-sand-50/40">
        <div className="container-page py-12 md:py-20">
          <h1 className="text-4xl md:text-5xl">{t('pages.pricing.title')}</h1>
          <p className="mt-4 max-w-prose text-lg text-ink-700">{t('public.pricing.lead')}</p>

          <h2 className="mt-12 text-2xl md:text-3xl">{t('public.pricing.forOwners')}</h2>
          <div className="mt-5"><PlanCards /></div>

          <h2 className="mt-14 text-2xl md:text-3xl">{t('public.pricing.forInvestors')}</h2>
          <p className="mt-3 max-w-prose text-ink-700">{t('public.pricing.investor.lead')}</p>
          <div className="mt-5"><PlanCards role="investor" /></div>
        </div>
      </section>

      <section className="container-page py-16 md:py-20" aria-labelledby="compare-title">
        <h2 id="compare-title" className="text-3xl">{t('public.pricing.compareTitle')}</h2>
        <div className="relative -mx-4 mt-8 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table aria-labelledby="compare-title" className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky start-0 z-10 border-b border-ink-200 bg-white py-3 pe-4 text-start font-medium text-ink-600">{t('public.pricing.feature')}</th>
                {PLANS.map((p) => <th key={p.id} scope="col" className="border-b border-ink-200 px-3 py-3 text-center"><PlanBadge plan={p.id} /></th>)}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((key) => (
                <tr key={key}>
                  <th scope="row" className="sticky start-0 z-10 border-b border-ink-100 bg-white py-4 pe-4 text-start font-medium text-ink-800">{t(`public.pricing.rows.${key}`)}</th>
                  {PLANS.map((p) => <td key={p.id} className={`border-b border-ink-100 px-3 py-4 text-center text-navy-900 ${p.popular ? 'bg-emerald-50/60' : ''}`}>{cell(p, key)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mt-14 text-2xl">{t('public.pricing.investor.compareTitle')}</h3>
        <div className="relative -mx-4 mt-6 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table aria-label={t('public.pricing.investor.compareTitle')} className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky start-0 z-10 border-b border-ink-200 bg-white py-3 pe-4 text-start font-medium text-ink-600">{t('public.pricing.feature')}</th>
                {INVESTOR_PLANS.map((p) => <th key={p.id} scope="col" className="border-b border-ink-200 px-3 py-3 text-center"><PlanBadge plan={p.id} /></th>)}
              </tr>
            </thead>
            <tbody>
              {Object.entries(INVESTOR_ROWS).map(([key, render]) => (
                <tr key={key}>
                  <th scope="row" className="sticky start-0 z-10 border-b border-ink-100 bg-white py-4 pe-4 text-start font-medium text-ink-800">{t(`public.pricing.investor.rows.${key}`)}</th>
                  {INVESTOR_PLANS.map((p) => <td key={p.id} className={`border-b border-ink-100 px-3 py-4 text-center text-navy-900 ${p.popular ? 'bg-emerald-50/60' : ''}`}>{render(p, t)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 max-w-prose text-sm text-ink-600">{t('public.pricing.investor.note')}</p>
      </section>

      <section className="container-page pb-16 md:pb-24" aria-labelledby="fee-title">
        <div className="grid gap-8 rounded-[2rem] border border-ink-100 p-6 md:p-10 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 id="fee-title" className="text-3xl">{t('public.pricing.fee.title')}</h2>
            <p className="mt-3 text-ink-700">{t('ui.fee.rule', { min: formatTND(FEE_MIN_TND) })}</p>
            <div className="mt-6 flex gap-3 rounded-2xl bg-navy-50 p-4 text-sm" role="note">
              <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" aria-hidden />
              <div>
                <p className="font-semibold text-navy-900">{t('public.pricing.fee.refundTitle')}</p>
                <p className="mt-1 text-ink-700">{t('ui.fee.refundRule', { days: FUNDING_WINDOW_DAYS })}</p>
              </div>
            </div>
            <p className="mt-4 flex items-start gap-2 text-sm text-ink-600"><CreditCard className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('public.pricing.fee.card')}</p>
          </div>
          <div className="rounded-2xl bg-sand-50 p-5">
            <p className="font-semibold text-navy-900">{t('public.pricing.fee.example', { amount: formatTND(EXAMPLE) })}</p>
            <ul className="mt-3 grid gap-4">
              {PLANS.map((p) => (
                <li key={p.id} className="rounded-xl bg-white p-4 ring-1 ring-sand-200">
                  <PlanBadge plan={p.id} />
                  <div className="mt-2"><FeeReceipt amount={EXAMPLE} plan={p.id} showRefund={false} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  )
}
