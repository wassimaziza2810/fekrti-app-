import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, HandCoins, Lock, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { refundService } from '../services/refundService'
import { tnd } from '../services/paymentService'
import { formatDate, formatTND } from '../services/format'

const TONE = {
  pending: 'bg-gold-100 text-sand-900',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-terracotta-100 text-terracotta-800',
}

/**
 * Floating refund demand (owner and investor): the amount already paid is read from the server and
 * shown read-only; the user only writes why. Mounted once in the app layout.
 */
export default function RefundRequest() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const toast = useToast()
  const eligible = user.role === 'owner' || user.role === 'investor'
  const [open, setOpen] = useState(false)
  const [data, setData] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !eligible) return
    let live = true
    setData(null)
    refundService
      .summary()
      .then((d) => live && setData(d))
      .catch(() => live && setData(false))
    return () => {
      live = false
    }
  }, [open, eligible])

  if (!eligible) return null

  const asked = data?.open
  const canAsk = data && !asked && data.amountPaid > 0
  const submit = async (e) => {
    e.preventDefault()
    if (reason.trim().length < 10) return
    setBusy(true)
    try {
      const created = await refundService.ask(reason.trim())
      setData((d) => ({ ...d, open: created }))
      setReason('')
      toast(t('shared.refund.success'), 'success')
    } catch (err) {
      toast(t(err.code === 'REFUND_ALREADY_ASKED' ? 'shared.refund.pending' : `errors.${err.code || 'SERVER_ERROR'}`), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed bottom-24 start-4 z-30 md:bottom-6 md:start-6 print:hidden">
      <AnimatePresence>
        {open && (
          <motion.section
            id="refund-panel"
            aria-labelledby="refund-title"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.2 } }}
            exit={{ opacity: 0, y: 6, transition: { duration: 0.14 } }}
            className="absolute bottom-16 start-0 max-h-[75vh] w-[min(23rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-white/60 bg-white/90 p-4 shadow-lift backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="refund-title" className="text-lg text-navy-900">{t('shared.refund.title')}</h2>
                <p className="mt-0.5 text-sm text-ink-600">{t('shared.refund.intro')}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('shared.refund.close')} className="icon-btn shrink-0 text-ink-600 hover:bg-ink-50">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {data === false ? (
              <p className="mt-4 text-sm text-terracotta-700">{t('shared.refund.error')}</p>
            ) : !data ? (
              <p className="mt-4 text-sm text-ink-500">{t('shared.loading')}</p>
            ) : (
              <>
                {/* The amount is read-only on purpose: it comes from the payments Fekrti recorded. */}
                <div className="mt-3 rounded-2xl bg-sand-100 px-4 py-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-sand-900">
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                    {t('shared.refund.amountPaid')}
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-navy-900">{formatTND(tnd(data.amountPaid), { decimals: 0 })}</p>
                  <p className="mt-1 text-xs text-ink-600">{t('shared.refund.amountHint')}</p>
                  {data.refunded > 0 && (
                    <p className="mt-1 text-xs text-ink-600">{t('shared.refund.alreadyRefunded', { amount: formatTND(tnd(data.refunded), { decimals: 0 }) })}</p>
                  )}
                </div>

                <dl className="mt-3 divide-y divide-ink-50 rounded-2xl border border-ink-100 px-3">
                  <div className="flex items-baseline justify-between gap-2 py-2">
                    <dt className="text-xs text-ink-600">{t('shared.refund.name')}</dt>
                    <dd className="text-sm font-medium text-navy-900">{data.user.fullName}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 py-2">
                    <dt className="text-xs text-ink-600">{t('shared.refund.email')}</dt>
                    <dd className="max-w-[60%] truncate text-sm text-navy-900" dir="ltr">{data.user.email}</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 py-2">
                    <dt className="text-xs text-ink-600">{t('shared.refund.account')}</dt>
                    <dd className="text-sm text-navy-900">{t(`shared.profile.roleLabel.${data.user.role}`)}</dd>
                  </div>
                </dl>

                {asked ? (
                  <div className="mt-3 rounded-2xl border border-ink-100 p-3">
                    <span className={`pill ${TONE[asked.status] || TONE.pending}`}>{t(`shared.refund.status.${asked.status}`)}</span>
                    <p className="mt-2 text-sm text-ink-700">{t('shared.refund.pending')}</p>
                    <p className="mt-1 text-xs text-ink-500">{t('shared.refund.askedOn', { date: formatDate(asked.askedAt) })}</p>
                    {asked.note && (
                      <p className="mt-2 rounded-xl bg-ink-50 px-3 py-2 text-sm text-ink-800">
                        <span className="block text-xs text-ink-600">{t('shared.refund.note')}</span>
                        {asked.note}
                      </p>
                    )}
                  </div>
                ) : !data.amountPaid ? (
                  <p className="mt-3 text-sm text-ink-600">{t(data.refunded > 0 ? 'shared.refund.allRefunded' : 'shared.refund.nothingPaid')}</p>
                ) : (
                  <form onSubmit={submit} className="mt-3 space-y-2">
                    <label htmlFor="refund-reason" className="label">{t('shared.refund.reason')}</label>
                    <textarea
                      id="refund-reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t('shared.refund.reasonHint')}
                      maxLength={1000}
                      className="input"
                    />
                    <p className="text-xs text-ink-500">{t('shared.refund.reasonHint')}</p>
                    <button type="submit" disabled={busy || !canAsk || reason.trim().length < 10} className="btn-primary w-full justify-center">
                      <HandCoins className="h-4 w-4" aria-hidden />
                      {busy ? t('shared.refund.sending') : t('shared.refund.submit')}
                    </button>
                  </form>
                )}
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="refund-panel"
        aria-label={open ? t('shared.refund.close') : t('shared.refund.button')}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-navy-900 shadow-lg ring-1 ring-ink-100 hover:bg-ink-50"
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <HandCoins className="h-5 w-5" aria-hidden />}
        <span className="hidden sm:inline">{open ? t('shared.refund.close') : t('shared.refund.button')}</span>
      </button>
    </div>
  )
}
