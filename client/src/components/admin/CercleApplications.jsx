import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UserCheck } from 'lucide-react'
import { useAsync, Skeleton } from '../ui'
import { useToast } from '../../context/ToastContext'
import { paymentService } from '../../services/paymentService'
import { formatDate } from '../../services/format'

const TONE = { pending: 'bg-gold-100 text-gold-900', approved: 'bg-azure-50 text-azure-800', active: 'bg-emerald-100 text-emerald-800', rejected: 'bg-terracotta-50 text-terracotta-800' }

/** Phase 3: Circle requests for the principal admin. 10 new members per quarter; the member pays 650 TND per year. */
export default function CercleApplications() {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(null)
  const { data, loading, reload } = useAsync(() => paymentService.adminCercle(), [])

  const decide = async (row, status) => {
    setBusy(`${row.id}:${status}`)
    try {
      await paymentService.decideCercle(row.id, status)
      toast(t(status === 'approved' ? 'admin.cercle.approvedToast' : 'admin.cercle.rejectedToast'), 'success')
      reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section aria-labelledby="cercle-admin-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="cercle-admin-title" className="text-xl">{t('admin.cercle.title')}</h2>
          <p className="mt-0.5 text-sm text-ink-600">{t('admin.cercle.text')}</p>
        </div>
        {data && (
          <span className={`pill ${data.quarter.full ? TONE.rejected : TONE.active}`}>
            {t('admin.cercle.quarter', { approved: data.quarter.approved, limit: data.quarter.limit })}
          </span>
        )}
      </div>
      {loading && !data ? (
        <Skeleton className="mt-3 h-24 w-full rounded-2xl" />
      ) : !data?.members.length ? (
        <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.cercle.empty')}</p>
      ) : (
        <ul className="mt-3 grid gap-2 lg:grid-cols-2">
          {data.members.map((m) => (
            <li key={m.id} className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block font-semibold text-navy-900">{m.name}</span>
                  <span className="block truncate text-sm text-ink-600" dir="ltr">{m.email}</span>
                </span>
                <span className={`pill ${TONE[m.status] || TONE.pending}`}>{t(`admin.cercle.status.${m.status}`)}</span>
              </div>
              <p className="mt-1 text-xs text-ink-600">
                {m.active && m.expiresAt ? t('admin.cercle.until', { date: formatDate(m.expiresAt) }) : t('admin.cercle.requested', { date: formatDate(m.requestedAt) })}
              </p>
              {m.status === 'pending' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => decide(m, 'approved')} disabled={busy !== null || data.quarter.full} className="btn-primary" title={data.quarter.full ? t('admin.cercle.full') : undefined}>
                    <UserCheck className="h-4 w-4" aria-hidden />
                    {t('admin.cercle.approve')}
                  </button>
                  <button type="button" onClick={() => decide(m, 'rejected')} disabled={busy !== null} className="btn-outline">{t('admin.cercle.reject')}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
