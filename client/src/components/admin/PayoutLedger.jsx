import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck, FileText, Receipt, Wallet } from 'lucide-react'
import { useAsync, Skeleton, EmptyState } from '../ui'
import { useToast } from '../../context/ToastContext'
import { paymentService, tnd } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'

/** Payout ledger (step 3): pay the revenue share, keep the transfer reference and the proof, print the receipt. */
export default function PayoutLedger() {
  const { t } = useTranslation()
  const toast = useToast()
  const [status, setStatus] = useState('due')
  const list = useAsync(() => paymentService.payouts(status), [status])
  const [fields, setFields] = useState({})
  const [busy, setBusy] = useState(null)

  const set = (id, key, value) => setFields((f) => ({ ...f, [id]: { ...f[id], [key]: value } }))

  const settle = async (row) => {
    const form = fields[row.id] || {}
    if ((form.reference || '').trim().length < 2) return
    setBusy(row.id)
    try {
      await paymentService.settlePayout(row.id, {
        reference: form.reference.trim(),
        note: form.note || '',
        proof: form.proof || null,
      })
      toast(t('admin.money.payouts.paid'), 'success')
      setFields((f) => ({ ...f, [row.id]: {} }))
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  const openProof = async (kind, id) => {
    try {
      const url = await paymentService.proofUrl(kind, id)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  const d = list.data

  return (
    <section aria-labelledby="payouts-title">
      <h2 id="payouts-title" className="text-xl">{t('admin.money.payouts.title')}</h2>
      <p className="mt-0.5 max-w-prose text-sm text-ink-600">{t('admin.money.payouts.text')}</p>

      <div role="tablist" aria-label={t('admin.money.payouts.filter')} className="mt-3 flex gap-1">
        {['due', 'paid'].map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
            className={`min-h-[44px] rounded-full px-4 text-sm font-semibold ${status === s ? 'bg-navy-900 text-white' : 'bg-white text-navy-900 ring-1 ring-ink-100'}`}
          >
            {t(`admin.money.payouts.status.${s}`)}
          </button>
        ))}
      </div>

      {!d && list.loading ? (
        <div className="mt-3 space-y-2"><Skeleton className="h-20 w-full rounded-2xl" /><Skeleton className="h-20 w-full rounded-2xl" /></div>
      ) : !d?.rows?.length ? (
        <div className="mt-3">
          <EmptyState
            icon={Wallet}
            title={t(status === 'due' ? 'admin.money.payouts.emptyTitle' : 'admin.money.payouts.emptyPaidTitle')}
            text={t('admin.money.payouts.emptyText')}
          />
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-600">
            {status === 'due'
              ? t('admin.money.payouts.dueTotal', { count: d.totals.due, total: formatTND(tnd(d.totals.dueAmount), { decimals: 2 }) })
              : t('admin.money.payouts.paidTotal', { count: d.totals.paid, total: formatTND(tnd(d.totals.paidAmount), { decimals: 2 }) })}
          </p>
          <ul className="mt-3 space-y-2">
            {d.rows.map((row) => (
              <li key={row.id} className="panel p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-navy-900">
                    {row.projectName || '—'}
                    <span className="ms-2 text-sm font-normal text-ink-600">{row.investorName}</span>
                  </p>
                  <span className="tabular-nums font-semibold text-navy-900">{formatTND(tnd(row.amount), { decimals: 3 })}</span>
                </div>
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-600">
                  <span>{t('admin.money.payouts.month', { month: row.month })}</span>
                  <span>#{row.id}</span>
                  {row.status === 'paid' && row.paidAt && <span>{t('admin.money.payouts.paidOn', { date: formatDate(row.paidAt) })}</span>}
                  {row.reference && <span dir="ltr">{row.reference}</span>}
                </p>

                {row.status === 'due' ? (
                  <form
                    onSubmit={(e) => { e.preventDefault(); settle(row) }}
                    className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
                  >
                    <label>
                      <span className="sr-only">{t('admin.money.payouts.reference', { investor: row.investorName })}</span>
                      <input
                        value={fields[row.id]?.reference || ''}
                        onChange={(e) => set(row.id, 'reference', e.target.value)}
                        placeholder={t('admin.money.payouts.referenceHint')}
                        className="input"
                      />
                    </label>
                    <label>
                      <span className="sr-only">{t('admin.money.payouts.proof')}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => set(row.id, 'proof', e.target.files?.[0] || null)}
                        className="input file:me-3 file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-navy-900"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy === row.id || (fields[row.id]?.reference || '').trim().length < 2}
                      className="btn-invest justify-center"
                    >
                      <CircleCheck className="h-4 w-4" aria-hidden />
                      {t('admin.money.payouts.markPaid')}
                    </button>
                    <p className="text-xs text-ink-500 sm:col-span-2">{t('admin.money.payouts.proofHint')}</p>
                  </form>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={`/receipts/payout/${row.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-ghost"
                    >
                      <Receipt className="h-4 w-4" aria-hidden />
                      {row.receiptNo || t('admin.money.payouts.receipt')}
                    </a>
                    {row.hasProof && (
                      <button type="button" onClick={() => openProof('payout', row.id)} className="btn-ghost">
                        <FileText className="h-4 w-4" aria-hidden />
                        {t('admin.money.payouts.viewProof')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
