import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck, Wallet } from 'lucide-react'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { paymentService, tnd } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'

const FILTERS = ['refund_due', 'success', 'pending', 'failed', 'refunded', '']

/** Payments, and the 50% refunds to settle by hand (the demo card provider moves no money — ADR-003). */
export default function AdminPayments() {
  const { t } = useTranslation()
  useTitle(t('admin.payments.title'))
  const toast = useToast()
  const [status, setStatus] = useState('refund_due')
  const list = useAsync(() => paymentService.list(status), [status])
  const [notes, setNotes] = useState({})
  const [refs, setRefs] = useState({})

  const settle = async (p) => {
    try {
      await paymentService.markRefunded(p.id, { note: notes[p.id] || '', reference: refs[p.id] || '' })
      toast(t('admin.payments.refunded'), 'success')
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  return (
    <div className="container-page py-8 md:py-10">
      <h1 className="text-3xl md:text-4xl">{t('admin.payments.title')}</h1>
      <p className="mt-1 max-w-prose text-ink-600">{t('admin.payments.intro')}</p>
      <div role="tablist" aria-label={t('admin.payments.filter')} className="-mx-4 mt-5 flex gap-1 overflow-x-auto px-4">
        {FILTERS.map((f) => (
          <button key={f || 'all'} type="button" role="tab" aria-selected={status === f} onClick={() => setStatus(f)} className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold ${status === f ? 'bg-navy-900 text-white' : 'bg-white text-navy-900 ring-1 ring-ink-100'}`}>
            {f ? t(`ui.payment.status.${f}`) : t('admin.payments.all')}
          </button>
        ))}
      </div>
      <div className="mt-5">
        {list.loading && !list.data ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : !list.data?.length ? (
          <EmptyState icon={Wallet} title={t('admin.payments.emptyTitle')} text={t('admin.payments.emptyText')} />
        ) : (
          <ul className="space-y-2">
            {list.data.map((p) => (
              <li key={p.id} className="panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-navy-900">
                    {p.purpose === 'refund' && !p.refundOf
                      ? t('shared.profile.refundReceived')
                      : t(`ui.payment.purpose.${p.purpose}`, { plan: p.plan && t(`ui.plans.${p.plan}.name`), project: p.projectName || '' })}
                    <span className="ms-2 text-sm font-normal text-ink-600">{p.user?.name} · {p.user?.email}</span>
                  </p>
                  <span className="text-lg font-bold tabular-nums text-navy-900">{formatTND(tnd(p.amount), { decimals: 3 })}</span>
                </div>
                <p className="mt-1 text-xs text-ink-600">
                  #{p.id} · {formatDate(p.createdAt)} · {t(`ui.payment.status.${p.status}`)}
                  {p.providerPaymentId && <> · <span dir="ltr">{p.providerPaymentId}</span></>}
                </p>
                {p.status === 'refund_due' && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <label className="flex-1">
                      <span className="sr-only">{t('admin.payments.reference')}</span>
                      <input value={refs[p.id] || ''} onChange={(e) => setRefs((n) => ({ ...n, [p.id]: e.target.value }))} placeholder={t('admin.payments.reference')} className="input" />
                    </label>
                    <label className="flex-1">
                      <span className="sr-only">{t('admin.payments.note')}</span>
                      <input value={notes[p.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))} placeholder={t('admin.payments.note')} className="input" />
                    </label>
                    <button type="button" onClick={() => settle(p)} className="btn-invest"><CircleCheck className="h-4 w-4" aria-hidden />{t('admin.payments.markRefunded')}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
