import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CircleDollarSign, Clock, Lock } from 'lucide-react'
import { useAsync, Skeleton } from '../ui'
import { StaggerGroup, StaggerItem } from '../MotionKit'
import { useToast } from '../../context/ToastContext'
import { paymentService } from '../../services/paymentService'
import { formatDate, formatTND } from '../../services/format'

const TONE = { pending: 'bg-gold-100 text-gold-900', approved: 'bg-azure-50 text-azure-800', active: 'bg-emerald-100 text-emerald-800', rejected: 'bg-terracotta-50 text-terracotta-800' }

/**
 * Phase 3: the Circle for big investors. 650 TND per year, large projects from 50 000 TND, minimum ticket 5 000 TND,
 * 10 new members per quarter, 20 % of each large project kept for other investors. The investor asks, the principal
 * admin approves, then the yearly contribution is paid by (demo) card.
 */
export default function CercleCard() {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const { data, loading, reload } = useAsync(() => paymentService.cercle(), [])
  if (loading && !data) return <Skeleton className="mt-6 h-44 w-full rounded-2xl" />
  if (!data) return null
  const { membership: m, eligible, values } = data

  const ask = async () => {
    setBusy(true)
    try {
      await paymentService.requestCercle()
      toast(t('investor.cercle.requested'), 'success')
      reload()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  const pay = async () => {
    setBusy(true)
    try {
      await paymentService.payCercle() // leaves the page for the card checkout
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
      setBusy(false)
    }
  }

  const reason = eligible && !eligible.ok
    ? t(`investor.cercle.reason.${eligible.reason}`, { amount: formatTND(eligible.min ?? 0), current: formatTND(Math.round(eligible.current ?? 0)) })
    : null

  return (
    <section aria-labelledby="cercle-title" className="mt-6 rounded-2xl border border-gold-200 bg-gold-50/60 p-4 sm:p-5">
      <h3 id="cercle-title" className="flex items-center gap-2 text-base text-navy-900">
        <CircleDollarSign className="h-5 w-5 text-gold-700" aria-hidden />
        {t('investor.cercle.title')}
      </h3>
      <p className="mt-1 text-sm text-ink-700">{t('investor.cercle.text')}</p>
      <StaggerGroup as="ul" className="mt-3 grid gap-1.5 text-sm text-ink-800 sm:grid-cols-2">
        {[
          t('investor.cercle.values.contribution', { amount: formatTND(values.contributionTnd) }),
          t('investor.cercle.values.large', { amount: formatTND(values.envergureMinTnd) }),
          t('investor.cercle.values.ticket', { amount: formatTND(values.minTicketEnvergure) }),
          t('investor.cercle.values.others', { pct: values.othersSharePct, amount: formatTND(values.othersMinTicket) }),
          t('investor.cercle.values.early', { hours: values.earlyAccessHours }),
          t('investor.cercle.values.quarter', { count: values.newPerQuarter }),
          t('investor.cercle.values.total', { amount: formatTND(values.minTotalInvestedTnd) }),
        ].map((line) => (
          <StaggerItem as="li" key={line}>{line}</StaggerItem>
        ))}
      </StaggerGroup>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {m && (
          <span className={`pill ${TONE[m.status] || TONE.pending}`}>{t(`investor.cercle.status.${m.status}`)}</span>
        )}
        {m?.active && m.expiresAt && (
          <span className="text-sm text-ink-700">{t('investor.cercle.activeUntil', { date: formatDate(m.expiresAt) })}</span>
        )}
        {m?.status === 'pending' && (
          <span className="flex items-center gap-1.5 text-sm text-ink-700"><Clock className="h-4 w-4" aria-hidden />{t('investor.cercle.pendingText')}</span>
        )}
        {m?.status === 'approved' && <span className="text-sm text-ink-700">{t('investor.cercle.approvedText')}</span>}
        {m?.canPay && (
          <button type="button" onClick={pay} disabled={busy} className="btn-primary">
            {m.active ? t('investor.cercle.renew', { amount: formatTND(values.contributionTnd) }) : t('investor.cercle.pay', { amount: formatTND(values.contributionTnd) })}
          </button>
        )}
        {!m && eligible?.ok && (
          <button type="button" onClick={ask} disabled={busy} className="btn-primary">{t('investor.cercle.join')}</button>
        )}
        {!m && reason && (
          <span className="flex items-center gap-1.5 text-sm text-ink-700"><Lock className="h-4 w-4 shrink-0" aria-hidden />{reason}</span>
        )}
        {m?.canRequest && (
          <button type="button" onClick={ask} disabled={busy} className="btn-outline">{t('investor.cercle.joinAgain')}</button>
        )}
      </div>
    </section>
  )
}
