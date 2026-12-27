import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { paymentService } from '../../services/paymentService'
import { usePageTitle } from '../../components/public/shared'
import PaymentShine from '../../components/PaymentShine'

/**
 * After the card checkout: asks the server for the payment status, then shows exactly one state —
 * verifying, success (what changed) or failed.
 */
export default function PaymentReturn() {
  const { t } = useTranslation()
  const { updateUser } = useAuth()
  const reduce = useReducedMotion()
  const [params] = useSearchParams()
  const pid = params.get('pid')
  const [state, setState] = useState({ phase: 'verifying' })
  usePageTitle(t('ui.payment.title'))

  useEffect(() => {
    if (!pid) return setState({ phase: 'failed' })
    let live = true
    const check = () =>
      paymentService.verify(pid).then(
        ({ payment, user }) => {
          if (!live) return
          if (user) updateUser(user)
          setState({ phase: payment.status === 'success' ? 'success' : payment.status === 'pending' ? 'pending' : 'failed', payment })
        },
        () => live && setState({ phase: 'failed' }),
      )
    check()
    return () => {
      live = false
    }
  }, [pid, updateUser])

  const p = state.payment
  const back = p?.purpose === 'plan' ? '/settings#plan' : p?.purpose === 'verification' ? '/settings/verification' : p?.purpose === 'investment' ? '/investor/profile' : p?.purpose === 'refund' ? '/profile' : '/owner/profile#projets'
  return (
    <div className="container-page max-w-xl py-12 md:py-20">
      <PaymentShine active={state.phase === 'success'} />
      <section className="card p-6 text-start md:p-8" aria-live="polite">
        {state.phase === 'verifying' && (
          <div className="flex items-center gap-3">
            <LoaderCircle className="h-7 w-7 animate-spin text-navy-700" aria-hidden />
            <p className="text-lg font-semibold text-navy-900">{t('ui.payment.verifying')}</p>
          </div>
        )}
        {state.phase === 'success' && (
          <>
            <motion.span initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.24 }} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white">
              <CircleCheck className="h-8 w-8" aria-hidden />
            </motion.span>
            <h1 className="mt-4 text-2xl md:text-3xl">{t('ui.payment.successTitle')}</h1>
            <p className="mt-2 text-ink-700">{p.purpose === 'plan' ? t('ui.payment.planActive', { plan: t(`ui.plans.${p.plan}.name`) }) : p.purpose === 'verification' ? t('ui.payment.verifiedNow') : p.purpose === 'investment' ? t('ui.payment.invested') : t('ui.payment.feePaid')}</p>
            <Link to={back} className="btn-primary mt-6">{t('ui.payment.continue')}</Link>
          </>
        )}
        {(state.phase === 'failed' || state.phase === 'pending') && (
          <>
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-terracotta-100 text-terracotta-700">
              <CircleAlert className="h-8 w-8" aria-hidden />
            </span>
            <h1 className="mt-4 text-2xl md:text-3xl">{t(state.phase === 'pending' ? 'ui.payment.pendingTitle' : 'ui.payment.failedTitle')}</h1>
            <p className="mt-2 text-ink-700">{t(state.phase === 'pending' ? 'ui.payment.pendingText' : 'ui.payment.failedText')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={state.phase === 'pending' ? `/payments/checkout?pid=${pid}` : back} className="btn-primary">{t('ui.payment.tryAgain')}</Link>
              <Link to="/" className="btn-outline">{t('ui.payment.back')}</Link>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
