import { useTranslation } from 'react-i18next'
import { AlertTriangle, BadgeCheck, CircleDashed, Clock, XCircle } from 'lucide-react'

const DAY = 86400000

/** Waiting time: neutral under 48 h, amber from 48 h, red from 96 h. Text + icon, never color alone. */
export function AgeChip({ since }) {
  const { t } = useTranslation()
  const hours = Math.max(0, (Date.now() - new Date(since)) / 3600000)
  const [tone, Icon] = hours >= 96 ? ['bg-terracotta-100 text-terracotta-800', AlertTriangle] : hours >= 48 ? ['bg-gold-100 text-gold-900', Clock] : ['bg-ink-100 text-ink-700', Clock]
  const label = hours < 24 ? t('admin.room.age.hours', { count: Math.floor(hours) }) : t('admin.room.age.days', { count: Math.floor(hours / 24) })
  return (
    <span className={`pill shrink-0 tabular-nums ${tone}`} title={new Date(since).toLocaleString()}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  )
}
export const ageDays = (since) => Math.floor((Date.now() - new Date(since)) / DAY)

const RNE = {
  not_checked: ['bg-ink-100 text-ink-700', CircleDashed],
  verified: ['bg-emerald-100 text-emerald-800', BadgeCheck],
  mismatch: ['bg-gold-100 text-gold-900', AlertTriangle],
  not_found: ['bg-terracotta-100 text-terracotta-800', XCircle],
  struck_off: ['bg-terracotta-100 text-terracotta-800', XCircle],
}
export const RNE_STATUSES = Object.keys(RNE)

/** RNE status set by the admin after checking the official register. */
export function RneChip({ status = 'not_checked', className = '' }) {
  const { t } = useTranslation()
  const [tone, Icon] = RNE[status] || RNE.not_checked
  return (
    <span className={`pill shrink-0 ${tone} ${className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`admin.room.rneStatus.${status}`)}
    </span>
  )
}
