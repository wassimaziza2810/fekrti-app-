import { useTranslation } from 'react-i18next'
import { RotateCcw } from 'lucide-react'
import { feeFor, FUNDING_WINDOW_DAYS } from '../services/planService'
import { formatTND } from '../services/format'

const money = (n) => formatTND(n, { decimals: 3 })

/**
 * Receipt-style fee breakdown (design-system/fekrti/pages/payments.md): a fixed fee by objective tier,
 * the same for every plan, paid only once the admin approves the project (§5, §6).
 */
export default function FeeReceipt({ amount, plan = 'basic', dark = false, showRefund = true }) {
  const { t } = useTranslation()
  const f = feeFor(amount)
  const muted = dark ? 'text-navy-200' : 'text-ink-600'
  return (
    <div>
      <dl className="space-y-1.5 text-sm tabular-nums">
        <div className="flex justify-between gap-3"><dt className={muted}>{t('ui.fee.amount')}</dt><dd>{formatTND(f.amount)}</dd></div>
        <div className="flex justify-between gap-3">
          <dt className={muted}>{t('ui.fee.tier', { index: f.tier + 1 })}</dt>
          <dd>{money(f.fee)}</dd>
        </div>
        <div className={`flex justify-between gap-3 border-t pt-2 text-base font-semibold ${dark ? 'border-navy-700' : 'border-ink-100'}`}>
          <dt>{t('ui.fee.total')}</dt>
          <dd className={`text-2xl ${dark ? 'text-gold-300' : 'text-navy-900'}`}>{money(f.fee)}</dd>
        </div>
      </dl>
      <p className={`mt-2 text-xs ${muted}`}>{t('ui.fee.rule')}</p>
      {showRefund && (
        <p className={`mt-3 flex items-start gap-2 text-xs ${muted}`}>
          <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {t('ui.fee.refundRule', { days: FUNDING_WINDOW_DAYS })}
        </p>
      )}
    </div>
  )
}
