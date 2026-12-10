import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { governorateById } from '../../services/projectService'
import { pick } from '../../services/format'
import { ArrowLeft, CircleCheck, CircleX, Clock, EyeOff, Ban, Flag, PenLine } from 'lucide-react'

export const PROJECT_STATUS = {
  draft: { icon: Clock, pill: 'bg-ink-100 text-ink-700', fill: 'fill-ink-300', dot: 'bg-ink-300' },
  submitted: { icon: Clock, pill: 'bg-gradient-to-br from-gold-100 to-gold-200 text-gold-900 ring-1 ring-inset ring-gold-300/60', fill: 'fill-gold-400', dot: 'bg-gold-400' },
  in_review: { icon: Clock, pill: 'bg-gradient-to-br from-gold-100 to-gold-200 text-gold-900 ring-1 ring-inset ring-gold-300/60', fill: 'fill-gold-400', dot: 'bg-gold-400' },
  changes_requested: { icon: PenLine, pill: 'bg-gradient-to-br from-gold-200 to-gold-300 text-gold-900 ring-1 ring-inset ring-gold-400/60', fill: 'fill-gold-500', dot: 'bg-gold-500' },
  approved: { icon: CircleCheck, pill: 'bg-emerald-50 text-emerald-800', fill: 'fill-emerald-600', dot: 'bg-emerald-600' },
  unfunded: { icon: CircleX, pill: 'bg-ink-100 text-ink-700', fill: 'fill-ink-400', dot: 'bg-ink-400' },
  withdrawn: { icon: CircleX, pill: 'bg-ink-100 text-ink-700', fill: 'fill-ink-400', dot: 'bg-ink-400' },
  rejected: { icon: CircleX, pill: 'bg-terracotta-50 text-terracotta-800', fill: 'fill-terracotta-500', dot: 'bg-terracotta-500' },
}

/** Project status pill: icon + label, never color alone. */
export function StatusPill({ status }) {
  const { t } = useTranslation()
  const s = PROJECT_STATUS[status] || PROJECT_STATUS.in_review
  const Icon = s.icon
  return (
    <span className={`pill ${s.pill}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`ui.status.${status}`)}
    </span>
  )
}

const REPORT_STATUS = {
  open: { icon: Flag, pill: 'bg-terracotta-50 text-terracotta-800' },
  dismissed: { icon: CircleX, pill: 'bg-ink-100 text-ink-700' },
  resolved: { icon: Ban, pill: 'bg-navy-50 text-navy-800' },
  hidden: { icon: EyeOff, pill: 'bg-gold-100 text-gold-900' },
}
export function ReportPill({ status }) {
  const { t } = useTranslation()
  const s = REPORT_STATUS[status] || REPORT_STATUS.open
  const Icon = s.icon
  return (
    <span className={`pill ${s.pill}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`admin.reports.status.${status}`)}
    </span>
  )
}

const ROLE_TONE = { owner: 'bg-gold-100 text-gold-900', investor: 'bg-azure-50 text-azure-800', admin: 'bg-ink-100 text-ink-800' }
export function RolePill({ role }) {
  const { t } = useTranslation()
  return <span className={`pill ${ROLE_TONE[role] || ROLE_TONE.admin}`}>{t(`admin.roles.${role}`)}</span>
}

export function BackLink({ to, children }) {
  return (
    <Link to={to} className="btn-ghost -ms-3">
      <ArrowLeft className="h-4 w-4 flip-x" aria-hidden />
      {children}
    </Link>
  )
}

/** Value that settles `ms` after the last change (search boxes). */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export const RNE_FORMAT = /^\d{7}[A-Z]$/

/** Governorate id -> localized label. */
export const placeOf = (g) => (g ? pick(governorateById(g)?.label) || g : '—')
