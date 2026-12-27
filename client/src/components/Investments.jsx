import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BadgeCheck, Clock, CreditCard, HandCoins, TriangleAlert } from 'lucide-react'
import { useAsync, Modal } from './ui'
import { useToast } from '../context/ToastContext'
import { paymentService } from '../services/paymentService'
import { formatDate, formatTND } from '../services/format'

/** The funding action, shown only where the owner already accepted the investor's interest (§8). */
export function FundButton({ onClick, className = '' }) {
  const { t } = useTranslation()
  return (
    <button type="button" onClick={onClick} className={`btn-invest ${className}`}>
      <HandCoins className="h-4 w-4" aria-hidden />
      {t('investor.invest.fund')}
    </button>
  )
}

/**
 * §8 funding: the amount is checked against the plan limits, then the card checkout charges it and holds the money
 * as "reserved". The investment exists only once the card is paid, so this modal leaves for the checkout page.
 */
export function FundModal({ open, onClose, project }) {
  const { t } = useTranslation()
  const toast = useToast()
  const mine = useAsync(() => paymentService.investments().then((l) => l.filter((i) => i.projectId === project.id)), [project.id, open])
  const [amount, setAmount] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const close = () => {
    setAccepted(false)
    onClose()
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!accepted) return
    if (!(Number(amount) >= 100)) return toast(t('investor.invest.amountError'), 'error')
    setBusy(true)
    try {
      // Card payment first: the page moves to /payments/checkout once the payment is created.
      await paymentService.invest(project.id, Number(amount))
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} title={t('investor.invest.fundTitle', { name: project.name })}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <p className="text-sm text-ink-600">{t('investor.invest.fundHint')}</p>
        <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-4 text-sm text-terracotta-900" role="note">
          <p className="flex items-start gap-2 font-semibold"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{t('investor.invest.riskTitle')}</p>
          <p className="mt-1">{t('investor.invest.riskText')}</p>
        </div>
        <div>
          <label htmlFor="inv-amount" className="label">{t('investor.invest.amount')}</label>
          <input id="inv-amount" type="number" inputMode="numeric" min={100} value={amount} onChange={(e) => setAmount(e.target.value)} className="input tabular-nums" />
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-navy-900/15 p-3 has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 accent-navy-700" />
          <span className="text-sm text-navy-900">{t('investor.invest.riskCheck')}</span>
        </label>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={close} className="btn-ghost">{t('investor.cancel')}</button>
          <button type="submit" disabled={busy || !accepted} className="btn-invest">
            <CreditCard className="h-4 w-4" aria-hidden />
            {busy ? t('investor.invest.paying') : t('investor.invest.pay')}
          </button>
        </div>
      </form>
      {mine.data?.length > 0 && (
        <>
          <h3 className="mt-5 text-sm font-semibold text-navy-900">{t('investor.invest.mine')}</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {mine.data.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink-50 px-3 py-2">
                <span className="tabular-nums">{formatTND(i.amount)} · {formatDate(i.date)}</span>
                <span className={`pill ${i.confirmedByOwner ? 'bg-emerald-100 text-emerald-800' : 'bg-gold-100 text-sand-900'}`}>
                  {i.confirmedByOwner ? <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> : <Clock className="h-3.5 w-3.5" aria-hidden />}
                  {t(i.confirmedByOwner ? 'investor.invest.confirmed' : 'investor.invest.waiting')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}

/** Owner: investments recorded by investors on this project, waiting for the owner's confirmation. */
export function ConfirmInvestments({ projectId, onDone }) {
  const { t } = useTranslation()
  const toast = useToast()
  const list = useAsync(() => paymentService.investments().then((l) => l.filter((i) => i.projectId === projectId && !i.confirmedByOwner)), [projectId])
  if (!list.data?.length) return null
  const confirm = async (i) => {
    try {
      await paymentService.confirmInvestment(i.id)
      toast(t('owner.invest.confirmed', { name: i.investorName }), 'success')
      list.reload()
      onDone?.()
    } catch (err) {
      toast(t(`errors.${err.code || 'SERVER_ERROR'}`), 'error')
    }
  }
  return (
    <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6 lg:col-span-3" aria-labelledby="confirm-inv">
      <h2 id="confirm-inv" className="text-lg text-emerald-900">{t('owner.invest.title')}</h2>
      <p className="mt-1 text-sm text-emerald-900">{t('owner.invest.text')}</p>
      <ul className="mt-3 space-y-2">
        {list.data.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-3">
            <span><span className="font-semibold text-navy-900">{i.investorName}</span> · <span className="tabular-nums">{formatTND(i.amount)}</span> · {formatDate(i.date)}</span>
            <button type="button" onClick={() => confirm(i)} className="btn-invest">{t('owner.invest.confirm')}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}