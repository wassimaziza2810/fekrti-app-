import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import Avatar from '../Avatar'
import { formatCompactTND } from '../../services/format'
import { governorateLabel, sectorLabel } from './kit'

/** Pulsing "IN" dot for investors active right now. */
export function InDot() {
  const { t } = useTranslation()
  return (
    <span role="img" aria-label={t('owner.home.fame.active')} title={t('owner.home.fame.active')} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-pulsering rounded-full bg-emerald-500" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      IN
    </span>
  )
}

/** Horizontal scroll-snap carousel. Prev/next scroll by one card and respect RTL (scrollLeft is negative there). */
export default function FameCarousel({ investors }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const pos = Math.abs(el.scrollLeft)
    setEdges({ start: pos < 4, end: pos + el.clientWidth >= el.scrollWidth - 4 })
  }, [])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure, investors])

  const go = (dir) => {
    const el = ref.current
    const rtl = getComputedStyle(el).direction === 'rtl'
    const card = el.querySelector('li')
    const step = card ? card.offsetWidth + 16 : el.clientWidth * 0.8
    el.scrollBy({ left: dir * step * (rtl ? -1 : 1), behavior: 'smooth' })
  }

  return (
    <div>
      <div className="mb-3 flex justify-end gap-2">
        <button type="button" onClick={() => go(-1)} disabled={edges.start} aria-label={t('owner.home.fame.prev')} className="icon-btn border border-navy-900/15 bg-white text-navy-900 hover:bg-sand-100 disabled:opacity-40">
          <ChevronLeft className="h-5 w-5 flip-x" aria-hidden />
        </button>
        <button type="button" onClick={() => go(1)} disabled={edges.end} aria-label={t('owner.home.fame.next')} className="icon-btn border border-navy-900/15 bg-white text-navy-900 hover:bg-sand-100 disabled:opacity-40">
          <ChevronRight className="h-5 w-5 flip-x" aria-hidden />
        </button>
      </div>
      <ul
        ref={ref}
        onScroll={measure}
        tabIndex={0}
        role="region"
        aria-label={t('owner.home.fame.region')}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-3 [scrollbar-width:thin] sm:mx-0 sm:px-0"
      >
        {investors.map((inv, i) => (
          <li key={inv.id} className="w-[78%] shrink-0 snap-start sm:w-[44%] lg:w-[30%]">
            <article data-tilt className="relative flex h-full flex-col panel p-5">
              <span className="absolute end-4 top-4 text-sm font-semibold tabular-nums text-gold-600" aria-hidden="true">{i + 1}</span>
              <div className="flex items-center gap-3">
                <Avatar name={inv.name} size="md" />
                <div className="min-w-0 pe-6">
                  <h3 className="truncate text-base">{inv.name}</h3>
                  <p className="truncate text-sm text-ink-600">{inv.organization}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-600">
                {inv.isActive && <InDot />}
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden />{governorateLabel(inv.governorate)}</span>
                <span>{t('owner.home.fame.deals', { count: inv.deals })}</span>
              </div>
              <p className="mt-4 text-sm text-ink-600">
                {t('owner.home.fame.ticket')}
                <span className="ms-2 font-semibold tabular-nums text-navy-900">{formatCompactTND(inv.ticketMin)} – {formatCompactTND(inv.ticketMax)}</span>
              </p>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {inv.sectors.map((s) => (
                  <li key={s} className="rounded-full bg-sand-100 px-2.5 py-1 text-xs font-medium text-gold-900">{sectorLabel(s)}</li>
                ))}
              </ul>
            </article>
          </li>
        ))}
      </ul>
    </div>
  )
}
