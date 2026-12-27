import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CreditCard, FlaskConical, Lock } from 'lucide-react'
import { paymentService, tnd } from '../../services/paymentService'
import { formatTND } from '../../services/format'
import { usePageTitle } from '../../components/public/shared'

const TEST_CARDS = [
  ['4242 4242 4242 4242', 'success'],
  ['5555 5555 5555 4444', 'success'],
  ['4000 0000 0000 0002', 'declined'],
]
const groups = (v) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
const expiryMask = (v) => v.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2')

/**
 * Demo card checkout (design-system/fekrti/pages/payments.md). Test cards only: no real money moves, and the server
 * keeps nothing but the card brand and last 4 digits. ponytail: swap for a real gateway's hosted checkout later.
 */
export default function CardCheckout() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pid = params.get('pid')
  const [payment, setPayment] = useState(null)
  const [card, setCard] = useState({ name: '', number: '', expiry: '', cvc: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  usePageTitle(t('ui.payment.card.title'))

  useEffect(() => {
    paymentService.mine().then((list) => setPayment(list.find((p) => String(p.id) === pid) || null), () => {})
  }, [pid])

  const set = (k, v) => setCard((c) => ({ ...c, [k]: v }))
  const pay = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErrors({})
    try {
      await paymentService.payWithCard(pid, card)
      navigate(`/payments/return?pid=${pid}`, { replace: true })
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR' && err.fields) setErrors(err.fields)
      else if (err.code === 'ALREADY_PAID') navigate(`/payments/return?pid=${pid}`, { replace: true })
      setBusy(false)
    }
  }
  const field = (k, label, props) => (
    <div>
      <label htmlFor={`card-${k}`} className="label">{label}</label>
      <input id={`card-${k}`} value={card[k]} aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `card-${k}-err` : undefined} className={`input ${errors[k] ? 'input-error' : ''}`} {...props} />
      {errors[k] && <p id={`card-${k}-err`} className="field-error">{t(`ui.payment.card.errors.${errors[k]}`, { defaultValue: t('owner.errors.required') })}</p>}
    </div>
  )

  return (
    <div className="container-page max-w-md py-10 md:py-14">
      <div className="rounded-xl bg-gold-100 px-4 py-3 text-sm text-sand-900" role="note">
        <p className="flex items-center gap-2 font-semibold"><FlaskConical className="h-4 w-4 shrink-0" aria-hidden />{t('ui.payment.card.demo')}</p>
        <ul className="mt-2 space-y-0.5 tabular-nums" dir="ltr">
          {TEST_CARDS.map(([n, outcome]) => (
            <li key={n}>
              <button type="button" onClick={() => setCard((c) => ({ ...c, number: n, expiry: c.expiry || '12/30', cvc: c.cvc || '123', name: c.name || 'Test' }))} className="min-h-[32px] underline-offset-2 hover:underline">
                {n}
              </button>{' '}
              <span dir="auto">— {t(`ui.payment.card.${outcome}`)}</span>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={pay} noValidate className="card mt-4 grid gap-4 p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl"><CreditCard className="h-6 w-6 text-navy-700" aria-hidden />{t('ui.payment.card.title')}</h1>
          <p className="mt-1 text-ink-600">{payment ? t(`ui.payment.purpose.${payment.purpose}`, { plan: payment.plan && t(`ui.plans.${payment.plan}.name`), project: payment.projectName || '' }) : '…'}</p>
          <p className="mt-3 text-4xl font-bold tabular-nums text-navy-900">{payment ? formatTND(tnd(payment.amount), { decimals: 3 }) : '—'}</p>
        </div>
        {field('name', t('ui.payment.card.name'), { autoComplete: 'off', onChange: (e) => set('name', e.target.value) })}
        {field('number', t('ui.payment.card.number'), { dir: 'ltr', inputMode: 'numeric', autoComplete: 'off', placeholder: '4242 4242 4242 4242', onChange: (e) => set('number', groups(e.target.value)) })}
        <div className="grid grid-cols-2 gap-4">
          {field('expiry', t('ui.payment.card.expiry'), { dir: 'ltr', inputMode: 'numeric', autoComplete: 'off', placeholder: t('ui.payment.card.expiryPlaceholder'), onChange: (e) => set('expiry', expiryMask(e.target.value)) })}
          {field('cvc', t('ui.payment.card.cvc'), { dir: 'ltr', inputMode: 'numeric', autoComplete: 'off', maxLength: 3, placeholder: '123', onChange: (e) => set('cvc', e.target.value.replace(/\D/g, '').slice(0, 3)) })}
        </div>
        <button type="submit" disabled={busy || payment?.status !== 'pending'} className="btn-owner h-12">
          <Lock className="h-4 w-4" aria-hidden />
          {busy ? t('ui.payment.card.paying') : payment ? t('ui.payment.card.pay', { amount: formatTND(tnd(payment.amount), { decimals: 3 }) }) : t('ui.payment.card.pay', { amount: '' })}
        </button>
        <button type="button" onClick={() => navigate(-1)} className="btn-ghost">{t('common.cancel')}</button>
        <p className="text-xs text-ink-500">{t('ui.payment.card.noStorage')}</p>
      </form>
    </div>
  )
}
