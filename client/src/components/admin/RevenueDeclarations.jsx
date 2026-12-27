import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleCheck, Eye, Flag } from 'lucide-react'
import { useAsync, Skeleton } from '../ui'
import { useToast } from '../../context/ToastContext'
import { paymentService } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'

const TONE = {
  flagged: 'bg-terracotta-50 text-terracotta-800',
  cleared: 'bg-emerald-100 text-emerald-800',
  normal: 'bg-ink-100 text-ink-700',
}

/**
 * Admin check of the monthly revenue declarations: mismatches first (flagged automatically or by the admin),
 * the private supporting document can be opened, and the admin flags or clears each declaration with a note.
 */
export default function RevenueDeclarations() {
  const { t } = useTranslation()
  const toast = useToast()
  const list = useAsync(() => paymentService.declarations(), [])
  const [notes, setNotes] = useState({})
  const [busy, setBusy] = useState(null)
  const d = list.data

  const open = async (row) => {
    try {
      const url = await paymentService.declarationDocumentUrl(row.id)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }

  const mark = async (row, status) => {
    setBusy(row.id)
    try {
      await paymentService.flagDeclaration(row.id, status, notes[row.id] || '')
      toast(t('admin.money.declarations.saved'), 'success')
      list.reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(null)
    }
  }

  if (!d && list.loading) return <Skeleton className="h-40 w-full rounded-2xl" />
  if (!d) return null

  return (
    <section aria-labelledby="declarations-title">
      <h2 id="declarations-title" className="text-xl">{t('admin.money.declarations.title')}</h2>
      <p className="mt-0.5 text-sm text-ink-600">{t('admin.money.declarations.text', { count: d.flagged })}</p>
      {!d.declarations.length ? (
        <p className="mt-2 rounded-2xl bg-white p-4 text-sm text-ink-600 ring-1 ring-ink-100">{t('admin.money.declarations.empty')}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {d.declarations.map((row) => (
            <li key={row.id} className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-navy-900">
                  {row.projectName} <span className="ms-2 text-sm font-normal tabular-nums text-ink-600">{row.month}</span>
                </p>
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-navy-900">{formatTND(row.revenue, { decimals: 0 })}</span>
                  <span className={`pill ${TONE[row.status] || TONE.normal}`}>{t(`admin.money.declarations.status.${row.status}`)}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-600">
                {row.documentName} · {formatDate(row.createdAt)}
                {row.flagReason && ` · ${t(`admin.money.declarations.reason.${row.flagReason}`, { defaultValue: row.flagReason })}`}
              </p>
              {row.flagNote && <p className="mt-1 text-sm text-ink-700">{row.flagNote}</p>}
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
                <input
                  value={notes[row.id] || ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))}
                  placeholder={t('admin.money.declarations.note')}
                  aria-label={t('admin.money.declarations.note')}
                  className="input"
                />
                <button type="button" onClick={() => open(row)} className="btn-outline">
                  <Eye className="h-4 w-4" aria-hidden />
                  {t('admin.money.declarations.view')}
                </button>
                <button type="button" disabled={busy === row.id} onClick={() => mark(row, 'flagged')} className="btn bg-terracotta-600 text-white hover:bg-terracotta-700">
                  <Flag className="h-4 w-4" aria-hidden />
                  {t('admin.money.declarations.flag')}
                </button>
                <button type="button" disabled={busy === row.id} onClick={() => mark(row, 'cleared')} className="btn-invest">
                  <CircleCheck className="h-4 w-4" aria-hidden />
                  {t('admin.money.declarations.clear')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
