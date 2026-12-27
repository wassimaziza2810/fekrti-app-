import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CircleCheck, CircleX, FileText, HandCoins, ReceiptText, Wallet } from 'lucide-react'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { refundService } from '../../services/refundService'
import { paymentService, tnd } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'

const FILTERS = ['pending', 'approved', 'paid', 'rejected', '']
const TONE = { pending: 'bg-gold-100 text-sand-900', approved: 'bg-navy-50 text-navy-800', paid: 'bg-emerald-100 text-emerald-800', rejected: 'bg-terracotta-100 text-terracotta-800' }

const money = (n) => formatTND(tnd(n), { decimals: 0 })

/**
 * Admin refunds: every demand from owners and investors in one place, the approve/refuse decision,
 * the real payment with its transfer reference and proof, and each account's money balance.
 */
export default function AdminRefunds() {
  const { t } = useTranslation()
  useTitle(t('admin.refunds.title'))
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const list = useAsync(() => refundService.list(status), [status])
  const [notes, setNotes] = useState({})
  const [refs, setRefs] = useState({})
  const [proofs, setProofs] = useState({})
  const [busy, setBusy] = useState(null)

  const decide = async (row, decision) => {
    setBusy(row.id)
    try {
      await refundService.decide(row.id, decision, notes[row.id] || '')
      toast(t('admin.refunds.done'), 'success')
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  const settle = async (row) => {
    const reference = (refs[row.id] || '').trim()
    if (reference.length < 2) return
    setBusy(row.id)
    try {
      await refundService.settle(row.id, { reference, note: notes[row.id] || '', proof: proofs[row.id] || null })
      toast(t('admin.refunds.paidDone'), 'success')
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  const openProof = async (row) => {
    try {
      window.open(await paymentService.proofUrl('payment', row.paymentId), '_blank', 'noopener')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  const d = list.data
  const totals = d?.totals

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <div>
        <h1 className="text-3xl md:text-4xl">{t('admin.refunds.title')}</h1>
        <p className="mt-1 max-w-prose text-ink-600">{t('admin.refunds.intro')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['pending', totals?.pending, totals?.pendingAmount, t('admin.refunds.toReview')],
          ['approved', totals?.approved, totals?.approvedAmount, t('admin.refunds.toPay')],
          ['paid', totals?.paid, totals?.paidAmount, t('admin.refunds.paidLabel')],
        ].map(([key, count, amount, label]) => (
          <div key={key} className="card p-4">
            <p className="text-sm text-ink-600">{label}</p>
            {d ? (
              <>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-navy-900">{money(amount)}</p>
                <p className="text-xs text-ink-600">{t('admin.refunds.count', { count: count || 0 })}</p>
              </>
            ) : (
              <Skeleton className="mt-2 h-8 w-24" />
            )}
          </div>
        ))}
      </div>

      <section aria-labelledby="balances-title">
        <h2 id="balances-title" className="text-xl">{t('admin.refunds.balancesTitle')}</h2>
        <p className="mt-0.5 text-sm text-ink-600">{t('admin.refunds.balancesText')}</p>
        {!d ? (
          <Skeleton className="mt-3 h-32 w-full rounded-2xl" />
        ) : !d.balances.length ? (
          <p className="mt-3 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.refunds.balancesEmpty')}</p>
        ) : (
          <div className="mt-3 overflow-x-auto panel">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">{t('admin.refunds.balancesTitle')}</caption>
              <thead>
                <tr className="border-b border-ink-100 text-xs text-ink-600">
                  <th scope="col" className="p-3 text-start font-medium">{t('admin.refunds.colUser')}</th>
                  <th scope="col" className="p-3 text-start font-medium">{t('admin.refunds.colRole')}</th>
                  <th scope="col" className="p-3 text-end font-medium">{t('admin.refunds.colPaid')}</th>
                  <th scope="col" className="p-3 text-end font-medium">{t('admin.refunds.colRefunded')}</th>
                  <th scope="col" className="p-3 text-end font-medium">{t('admin.refunds.colAsked')}</th>
                  <th scope="col" className="p-3 text-end font-medium">{t('admin.refunds.colBalance')}</th>
                </tr>
              </thead>
              <tbody>
                {d.balances.map((row) => (
                  <tr key={row.user.id} className="border-b border-ink-50 last:border-0">
                    <th scope="row" className="p-3 text-start font-medium text-navy-900">
                      <span className="block">{row.user.name}</span>
                      <span className="block text-xs font-normal text-ink-600" dir="ltr">{row.user.email}</span>
                    </th>
                    <td className="p-3 text-start">{t(`shared.profile.roleLabel.${row.user.role}`)}</td>
                    <td className="p-3 text-end tabular-nums">{money(row.paid)}</td>
                    <td className="p-3 text-end tabular-nums">{money(row.refunded)}</td>
                    <td className="p-3 text-end tabular-nums">{money(row.asked)}</td>
                    <td className={`p-3 text-end font-semibold tabular-nums ${row.balance > 0 ? 'text-navy-900' : 'text-ink-600'}`}>{money(row.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="requests-title">
        <h2 id="requests-title" className="text-xl">{t('admin.refunds.requestsTitle')}</h2>
        <div role="tablist" aria-label={t('admin.refunds.filters')} className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4">
          {FILTERS.map((f) => (
            <button
              key={f || 'all'}
              type="button"
              role="tab"
              aria-selected={status === f}
              onClick={() => setStatus(f)}
              className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold ${status === f ? 'bg-navy-900 text-white' : 'bg-white text-navy-900 ring-1 ring-ink-100'}`}
            >
              {f ? t(`shared.refund.status.${f}`) : t('admin.refunds.all')}
            </button>
          ))}
        </div>

        <div className="mt-4">
          {!d ? (
            <Skeleton className="h-40 w-full rounded-2xl" />
          ) : !d.requests.length ? (
            <EmptyState icon={HandCoins} title={t('admin.refunds.emptyTitle')} text={t('admin.refunds.emptyText')} />
          ) : (
            <ul className="space-y-2">
              {d.requests.map((r) => (
                <li key={r.id} className="panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-navy-900">
                        {r.user?.name || '—'}
                        <span className="ms-2 text-sm font-normal text-ink-600">{r.user ? t(`shared.profile.roleLabel.${r.user.role}`) : ''}</span>
                      </p>
                      <p className="text-xs text-ink-600" dir="ltr">{r.user?.email}{r.user?.phone ? ` · ${r.user.phone}` : ''}</p>
                      <p className="mt-1 text-xs text-ink-500">#{r.id} · {formatDate(r.askedAt)}</p>
                    </div>
                    <div className="text-end">
                      <span className={`pill ${TONE[r.status] || TONE.pending}`}>{t(`shared.refund.status.${r.status}`)}</span>
                      <p className="mt-1 text-xs text-ink-600">{t('admin.refunds.amount')}</p>
                      <p className="text-lg font-semibold tabular-nums text-navy-900">{money(r.amount)}</p>
                    </div>
                  </div>

                  <p className="mt-3 rounded-xl bg-ink-50 px-3 py-2 text-sm text-ink-800">
                    <span className="block text-xs text-ink-600">{t('admin.refunds.reason')}</span>
                    {r.reason}
                  </p>

                  {r.note && <p className="mt-2 text-sm text-ink-700"><span className="text-xs text-ink-600">{t('admin.refunds.answer')} </span>{r.note}</p>}
                  {r.status === 'paid' && (
                    <p className="mt-2 text-xs text-ink-600">
                      {t('admin.refunds.paidOn', { date: formatDate(r.settledAt) })} · <span dir="ltr">{r.reference}</span>
                    </p>
                  )}

                  {r.status === 'pending' && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                      <label>
                        <span className="sr-only">{t('admin.refunds.note')}</span>
                        <input value={notes[r.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} placeholder={t('admin.refunds.note')} className="input" />
                      </label>
                      <button type="button" disabled={busy === r.id} onClick={() => decide(r, 'approved')} className="btn-invest justify-center">
                        <CircleCheck className="h-4 w-4" aria-hidden />
                        {t('admin.refunds.approve')}
                      </button>
                      <button type="button" disabled={busy === r.id} onClick={() => decide(r, 'rejected')} className="btn justify-center border border-terracotta-200 bg-white text-terracotta-700 hover:bg-terracotta-50">
                        <CircleX className="h-4 w-4" aria-hidden />
                        {t('admin.refunds.refuse')}
                      </button>
                    </div>
                  )}

                  {r.status === 'approved' && (
                    <div className="mt-3 space-y-2 rounded-xl border border-navy-100 p-3">
                      <p className="text-sm text-ink-700">{t('admin.refunds.payHint')}</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label>
                          <span className="sr-only">{t('admin.refunds.reference')}</span>
                          <input value={refs[r.id] || ''} onChange={(e) => setRefs((n) => ({ ...n, [r.id]: e.target.value }))} placeholder={t('admin.refunds.reference')} className="input" />
                        </label>
                        <label>
                          <span className="sr-only">{t('admin.refunds.note')}</span>
                          <input value={notes[r.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} placeholder={t('admin.refunds.note')} className="input" />
                        </label>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <label className="flex-1">
                          <span className="sr-only">{t('admin.refunds.proof')}</span>
                          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setProofs((p) => ({ ...p, [r.id]: e.target.files?.[0] || null }))} className="input w-full file:me-3 file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-navy-900" />
                        </label>
                        <button type="button" disabled={busy === r.id || (refs[r.id] || '').trim().length < 2} onClick={() => settle(r)} className="btn-invest justify-center">
                          <Wallet className="h-4 w-4" aria-hidden />
                          {t('admin.refunds.markPaid')}
                        </button>
                      </div>
                      <p className="text-xs text-ink-500">{t('admin.refunds.proofHint')}</p>
                    </div>
                  )}

                  {r.status === 'paid' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.paymentId && (
                        <Link to={`/receipts/payment/${r.paymentId}`} className="btn-ghost">
                          <ReceiptText className="h-4 w-4" aria-hidden />
                          {t('admin.refunds.receipt')}
                        </Link>
                      )}
                      {r.hasProof && (
                        <button type="button" onClick={() => openProof(r)} className="btn-ghost">
                          <FileText className="h-4 w-4" aria-hidden />
                          {t('admin.refunds.viewProof')}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
