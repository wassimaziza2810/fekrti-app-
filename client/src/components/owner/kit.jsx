import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock3, CheckCircle2, XCircle, PenLine } from 'lucide-react'
import { sectorById, governorateById } from '../../services/projectService'
import { pick } from '../../services/format'

/** document.title for a page, refreshed when the language changes. */
export function useDocumentTitle(title) {
  useEffect(() => {
    if (title) document.title = title
  }, [title])
}

/** The 8-point khatam star (two overlapping squares), used sparingly as a watermark. */
export function Khatam({ className = '' }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden="true">
      <g className="fill-none stroke-current" strokeWidth="2">
        <rect x="-32" y="-32" width="64" height="64" />
        <rect x="-32" y="-32" width="64" height="64" transform="rotate(45)" />
        <circle r="16" />
        <rect x="-11" y="-11" width="22" height="22" transform="rotate(22.5)" />
      </g>
    </svg>
  )
}

const STATUS = {
  draft: ['bg-ink-100 text-ink-700', Clock3],
  submitted: ['bg-gradient-to-br from-gold-100 to-gold-200 text-gold-900 ring-1 ring-inset ring-gold-300/60', Clock3],
  in_review: ['bg-gradient-to-br from-gold-100 to-gold-200 text-gold-900 ring-1 ring-inset ring-gold-300/60', Clock3],
  changes_requested: ['bg-gradient-to-br from-gold-200 to-gold-300 text-gold-900 ring-1 ring-inset ring-gold-400/60', PenLine],
  approved: ['bg-emerald-100 text-emerald-800', CheckCircle2],
  rejected: ['bg-terracotta-100 text-terracotta-800', XCircle],
  unfunded: ['bg-ink-100 text-ink-700', XCircle],
  withdrawn: ['bg-ink-100 text-ink-700', XCircle],
}

export function StatusPill({ status, className = '' }) {
  const { t } = useTranslation()
  const [tone, Icon] = STATUS[status] || STATUS.in_review
  return (
    <span className={`pill ${tone} ${className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {t(`ui.status.${status}`)}
    </span>
  )
}

export const sectorLabel = (id) => pick(sectorById(id)?.label) || id
export const governorateLabel = (id) => pick(governorateById(id)?.label) || id

/** Section heading used across the owner world: start aligned, small supporting line. */
export function SectionHead({ title, text, action, as: H = 'h2' }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-prose">
        <H className="text-2xl md:text-3xl">{title}</H>
        {text && <p className="mt-1.5 text-ink-600">{text}</p>}
      </div>
      {action}
    </div>
  )
}
