import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck, CreditCard, Wallet } from 'lucide-react'
import { useAsync, Skeleton, EmptyState } from '../../components/ui'
import { useToast } from '../../context/ToastContext'
import { paymentService, tnd } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'
import { useTitle } from '../../components/shared/SharedUI'
import PayoutLedger from '../../components/admin/PayoutLedger'
import RevenueDeclarations from '../../components/admin/RevenueDeclarations'
import CercleApplications from '../../components/admin/CercleApplications'

const CARD_TONE = { valid: 'bg-emerald-100 text-emerald-800', expired: 'bg-terracotta-50 text-terracotta-800', unknown: 'bg-ink-100 text-ink-700' }

/** §9 Argent: reserved funds, releases waiting, refunds to settle, revenue by month and type, cards. */
export default function AdminMoney() {
  const { t } = useTranslation()
  useTitle(t('admin.money.title'))
  const toast = useToast()
  const money = useAsync(() => paymentService.money(), [])
  const [forms, setForms] = useState({})
  const [busyKey, setBusyKey] = useState(null)
  const d = money.data
  const setField = (id, key, value) => setForms((f) => ({ ...f, [id]: { ...f[id], [key]: value } }))

  const approve = async (row) => {
    const key = `${row.projectId}:${row.stage}`
    setBusyKey(key)
    try {
      await paymentService.approveRelease(row.projectId, row.stage)
      toast(t('admin.money.releases.approved'), 'success')
      money.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusyKey(null)
    }
  }

  const settle = async (refund) => {
    const form = forms[refund.id] || {}
    if ((form.reference || '').trim().length < 2) return
    try {
      await paymentService.markRefunded(refund.id, { note: form.note || '', reference: form.reference.trim(), proof: form.proof || null })
      toast(t('admin.payments.refunded'), 'success')
      money.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  if (!d && money.loading) return <div className="container-page py-8"><Skeleton className="h-96 w-full rounded-2xl" /></div>
  if (!d) return <div className="container-page py-8"><p>{t('errors.SERVER_ERROR')}</p></div>

  return (
    <div className="container-page space-y-8 py-8 md:py-10">
      <div>
        <h1 className="text-3xl md:text-4xl">{t('admin.money.title')}</h1>
        <p className="mt-1 max-w-prose text-ink-600">{t('admin.money.intro')}</p>
      </div>

      <section aria-labelledby="reserved-title">
        <h2 id="reserved-title" className="text-xl">{t('admin.money.reserved.title')}</h2>
        {!d.reserved.length ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.money.reserved.empty')}</p>
        ) : (
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {d.reserved.map((r) => (
              <li key={r.projectId} className="panel p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-navy-900">{r.name}</p>
                  <span className="tabular-nums text-navy-900">{formatTND(tnd(r.reserved), { decimals: 0 })}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100" role="img" aria-label={t('admin.money.reserved.bar', { pct: r.pct, objective: formatTND(tnd(r.objective), { decimals: 0 }) })}>
                  <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${r.pct}%` }} />
                </div>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-600">
                  <span className="tabular-nums">{t('admin.money.reserved.pct', { pct: r.pct, objective: formatTND(tnd(r.objective), { decimals: 0 }) })}</span>
                  <span>{t('admin.money.reserved.investors', { count: r.investors })}</span>
                  {r.daysLeft != null && <span className={r.daysLeft < 0 ? 'font-semibold text-terracotta-700' : ''}>{t('admin.money.reserved.days', { count: r.daysLeft })}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="releases-title">
        <h2 id="releases-title" className="text-xl">{t('admin.money.releases.title')}</h2>
        <p className="mt-0.5 text-sm text-ink-600">{t('admin.money.releases.text')}</p>
        {!d.releaseQueue?.length ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.money.releases.empty')}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {d.releaseQueue.map((r) => {
              const key = `${r.projectId}:${r.stage}`
              return (
                <li key={key} className="panel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-navy-900">{r.projectName}</span>
                      <span className="block text-xs text-ink-600 tabular-nums">
                        {t(`admin.money.releases.next.${r.stage}`)} · {formatTND(tnd(r.amount), { decimals: 0 })} · {t('admin.money.releases.tickets', { count: r.tickets })}
                      </span>
                      {!r.ready && (
                        <span className="mt-1 block text-xs text-gold-900">
                          {r.stage === 'first' && !r.funded
                            ? t('admin.money.releases.notFunded')
                            : t('admin.money.releases.waitingUntil', { date: r.eligibleAt ? formatDate(r.eligibleAt) : '—' })}
                        </span>
                      )}
                    </span>
                    <button type="button" disabled={!r.ready || busyKey === key} onClick={() => approve(r)} className="btn-invest">
                      <CircleCheck className="h-4 w-4" aria-hidden />
                      {t(r.stage === 'first' ? 'admin.money.releases.approveFirst' : 'admin.money.releases.approveSecond')}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <RevenueDeclarations />

      <PayoutLedger />

      <section aria-labelledby="refunds-title">
        <h2 id="refunds-title" className="text-xl">{t('admin.money.refunds.title')}</h2>
        <p className="mt-0.5 text-sm text-ink-600">{t('admin.money.refunds.text', { count: d.refunds.due, total: formatTND(tnd(d.refunds.total), { decimals: 0 }) })}</p>
        {!d.refunds.rows.length ? (
          <EmptyState icon={Wallet} title={t('admin.money.refunds.emptyTitle')} text={t('admin.money.refunds.emptyText')} />
        ) : (
          <ul className="mt-3 space-y-2">
            {d.refunds.rows.map((r) => (
              <li key={r.id} className="panel p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-navy-900">{r.projectName} <span className="ms-2 text-sm font-normal text-ink-600">{r.userName}</span></p>
                  <span className="tabular-nums text-navy-900">{formatTND(tnd(r.amount), { decimals: 0 })}</span>
                </div>
                <p className="mt-1 text-xs text-ink-600">#{r.id} · {formatDate(r.createdAt)}</p>
                <form onSubmit={(e) => { e.preventDefault(); settle(r) }} className="mt-3 space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label>
                      <span className="sr-only">{t('admin.money.refunds.reference')}</span>
                      <input value={forms[r.id]?.reference || ''} onChange={(e) => setField(r.id, 'reference', e.target.value)} placeholder={t('admin.money.refunds.referenceHint')} className="input" />
                    </label>
                    <label>
                      <span className="sr-only">{t('admin.payments.note')}</span>
                      <input value={forms[r.id]?.note || ''} onChange={(e) => setField(r.id, 'note', e.target.value)} placeholder={t('admin.payments.note')} className="input" />
                    </label>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label className="flex-1">
                      <span className="sr-only">{t('admin.money.refunds.proof')}</span>
                      <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setField(r.id, 'proof', e.target.files?.[0] || null)} className="input w-full file:me-3 file:rounded-md file:border-0 file:bg-navy-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-navy-900" />
                    </label>
                    <button type="submit" disabled={(forms[r.id]?.reference || '').trim().length < 2} className="btn-invest"><CircleCheck className="h-4 w-4" aria-hidden />{t('admin.payments.markRefunded')}</button>
                  </div>
                  <p className="text-xs text-ink-500">{t('admin.money.refunds.proofHint')}</p>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="revenue-title">
        <h2 id="revenue-title" className="text-xl">{t('admin.money.revenue.title')}</h2>
        <p className="mt-0.5 text-sm text-ink-600">{t('admin.money.revenue.text')}</p>
        <div className="mt-3 overflow-x-auto panel">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('admin.money.revenue.title')}</caption>
            <thead>
              <tr className="border-b border-ink-100 text-start text-xs text-ink-600">
                <th scope="col" className="p-3 text-start font-medium">{t('admin.money.revenue.month')}</th>
                <th scope="col" className="p-3 text-end font-medium">{t('admin.money.revenue.plans')}</th>
                <th scope="col" className="p-3 text-end font-medium">{t('admin.money.revenue.fees')}</th>
                <th scope="col" className="p-3 text-end font-medium">{t('admin.money.revenue.commissions')}</th>
                <th scope="col" className="p-3 text-end font-medium">{t('admin.money.revenue.total')}</th>
              </tr>
            </thead>
            <tbody>
              {d.revenue.map((r) => (
                <tr key={r.month} className="border-b border-ink-50 last:border-0">
                  <th scope="row" className="p-3 text-start font-medium tabular-nums text-navy-900">{r.month}</th>
                  <td className="p-3 text-end tabular-nums">{formatTND(tnd(r.plans), { decimals: 0 })}</td>
                  <td className="p-3 text-end tabular-nums">{formatTND(tnd(r.fees), { decimals: 0 })}</td>
                  <td className="p-3 text-end tabular-nums">{formatTND(tnd(r.commissions), { decimals: 0 })}</td>
                  <td className="p-3 text-end font-semibold tabular-nums text-navy-900">{formatTND(tnd(r.total), { decimals: 0 })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="cards-title">
        <h2 id="cards-title" className="text-xl">{t('admin.money.cards.title')}</h2>
        <p className="mt-0.5 text-sm text-ink-600">{t('admin.money.cards.text')}</p>
        {!d.cards.length ? (
          <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.money.cards.empty')}</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {d.cards.map((c) => (
              <li key={c.id} className="panel p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-navy-900">
                    <CreditCard className="h-4 w-4 text-ink-600" aria-hidden />
                    {c.brand ? t(`admin.money.cards.brand.${c.brand}`, { defaultValue: c.brand }) : '—'}
                  </span>
                  <span className={`pill ${CARD_TONE[c.status] || CARD_TONE.unknown}`}>{t(`admin.money.cards.status.${c.status}`)}</span>
                </div>
                <p className="mt-2 text-lg tabular-nums text-navy-900" dir="ltr">
                  {c.first2 || '••'} •••• •••• ••••
                </p>
                <p className="text-xs text-ink-600">{c.userName}{c.expiry && ` · ${t('admin.money.cards.expiry', { date: c.expiry })}`}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CercleApplications />
    </div>
  )
}
