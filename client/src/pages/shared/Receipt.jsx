import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Printer, ReceiptText } from 'lucide-react'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import { paymentService, tnd } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'

/**
 * Receipt of a settlement (step 3): a revenue share paid to an investor, or a refund paid to an owner.
 * Print or save as PDF from the browser, so no PDF library is needed.
 */
export default function Receipt() {
  const { kind, id } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  useTitle(t('shared.receipt.title'))
  const valid = kind === 'payout' || kind === 'payment'
  const q = useAsync(() => (valid ? paymentService.receipt(kind, id) : Promise.resolve(null)), [kind, id])
  const r = q.data

  if (!valid || (!q.loading && !r)) {
    return (
      <div className="container-page py-10">
        <EmptyState icon={ReceiptText} title={t('shared.receipt.missingTitle')} text={t('shared.receipt.missingText')} />
      </div>
    )
  }
  if (!r) {
    return <div className="container-page py-10"><Skeleton className="h-96 w-full rounded-2xl" /></div>
  }

  const label = r.kind === 'payout'
    ? t('shared.receipt.kind.payout')
    : r.purpose === 'refund'
      ? t('shared.receipt.kind.refund')
      : t(`ui.payment.purpose.${r.purpose}`, { project: r.project?.name || '', plan: r.plan ? t(`ui.plans.${r.plan}.name`) : '' })
  const status = r.kind === 'payout' ? t(`shared.receipt.status.${r.status}`) : t(`ui.payment.status.${r.status}`)
  // A settlement (revenue share or refund) shows the transfer details; a card payment shows only the card.
  const settlement = r.kind === 'payout' || r.purpose === 'refund'
  const rows = [
    [t('shared.receipt.number'), r.number],
    [t('shared.receipt.issued'), formatDate(r.issuedAt)],
    [t('shared.receipt.beneficiary'), r.party?.name || '—'],
    [t('shared.receipt.email'), r.party?.email || '—'],
    [t('shared.receipt.project'), r.project?.name || '—'],
    r.kind === 'payout' && [t('shared.receipt.month'), r.month],
    [t('shared.receipt.what'), label],
    [t('shared.receipt.statusLabel'), status],
    settlement && [t('shared.receipt.paidOn'), r.settledAt ? formatDate(r.settledAt) : t('shared.receipt.notPaidYet')],
    settlement && [t('shared.receipt.reference'), r.reference || '—'],
    [t('shared.receipt.methodLabel'), settlement ? t('shared.receipt.method') : t('shared.receipt.methodCard')],
  ].filter(Boolean)

  return (
    <div className="container-page max-w-3xl py-8 md:py-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <button type="button" onClick={() => navigate(-1)} className="btn-ghost">
          <ArrowLeft className="h-4 w-4 flip-x" aria-hidden />
          {t('shared.receipt.back')}
        </button>
        <button type="button" onClick={() => window.print()} className="btn-primary">
          <Printer className="h-4 w-4" aria-hidden />
          {t('shared.receipt.print')}
        </button>
      </div>

      <article className="panel p-6 md:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-100 pb-5">
          <div>
            <p className="text-lg font-semibold tracking-tight text-navy-900">Fekrti</p>
            <p className="text-sm text-ink-600">{t('shared.receipt.tagline')}</p>
          </div>
          <div className="text-end">
            <h1 className="text-2xl text-navy-900">{t('shared.receipt.title')}</h1>
            <p className="mt-1 text-sm tabular-nums text-ink-600" dir="ltr">{r.number}</p>
          </div>
        </header>

        <dl className="mt-5 divide-y divide-ink-50">
          {rows.map(([term, value]) => (
            <div key={term} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
              <dt className="text-sm text-ink-600">{term}</dt>
              <dd className="text-sm font-medium text-navy-900">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 rounded-xl bg-sand-100 px-4 py-4">
          <p className="text-sm text-sand-900">{t('shared.receipt.amountPaid')}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums text-navy-900">{formatTND(tnd(r.amount), { decimals: 3 })}</p>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-ink-500">{r.kind === 'payout' ? t('shared.receipt.note') : t('shared.receipt.paymentNote')}</p>
        <p className="mt-2 text-xs text-ink-500">{t('shared.receipt.foot')}</p>
      </article>
    </div>
  )
}
