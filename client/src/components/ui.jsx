import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Heart, Star, X, BadgeCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LogoMark } from './Logo'

/** Runs an async service call; returns { data, loading, error, reload, setData }. */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const run = useCallback(() => {
    let live = true
    setState((s) => ({ ...s, loading: true }))
    fn()
      .then((data) => live && setState({ data, loading: false, error: null }))
      .catch((error) => live && setState({ data: null, loading: false, error }))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(run, [run])
  return { ...state, reload: run, setData: (data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data })) }
}

/** Section reveal on scroll: opacity + 12px, once. Reduced motion handled globally by MotionConfig. */
export function Reveal({ children, className = '', delay = 0, as = 'div', ...rest }) {
  const M = motion[as]
  return (
    <M initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.28, ease: 'easeOut', delay }} className={className} {...rest}>
      {children}
    </M>
  )
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />
}

export function CardSkeletons({ count = 3, className = 'h-40' }) {
  return Array.from({ length: count }, (_, i) => <Skeleton key={i} className={`${className} w-full rounded-2xl`} />)
}

export function EmptyState({ icon: Icon, title, text, action, to, onAction, tone = 'light' }) {
  return (
    <div className={`flex flex-col items-start gap-3 rounded-2xl border border-dashed p-6 ${tone === 'dark' ? 'border-white/20 text-navy-100' : 'border-ink-200 bg-white/60'}`}>
      <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone === 'dark' ? 'bg-white/10 text-emerald-300' : 'bg-sand-100 text-terracotta-600'}`}>{Icon ? <Icon className="h-5 w-5" aria-hidden /> : <LogoMark className="h-6 w-6" />}</span>
      <div>
        <p className={`font-semibold ${tone === 'dark' ? 'text-white' : 'text-navy-900'}`}>{title}</p>
        {text && <p className={`mt-1 text-sm ${tone === 'dark' ? 'text-navy-200' : 'text-ink-600'}`}>{text}</p>}
      </div>
      {action && (to ? <Link to={to} className="btn-primary mt-1">{action}</Link> : <button onClick={onAction} className="btn-primary mt-1">{action}</button>)}
    </div>
  )
}

export function ProgressBar({ value, max, tone = 'emerald', label }) {
  const pct = Math.min(100, Math.round((value / max) * 100) || 0)
  const bar = { emerald: 'bg-emerald-500', terracotta: 'bg-terracotta-500', navy: 'bg-navy-700', gold: 'bg-gold-400' }[tone]
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-ink-100">
      <motion.div className={`h-full rounded-full ${bar}`} initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.6, ease: 'easeOut' }} />
    </div>
  )
}

/** Accessible modal: focus trap, Esc to close, focus restored on close. */
export function Modal({ open, onClose, title, children, wide = false }) {
  const { t } = useTranslation()
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    const node = ref.current
    const focusables = () => node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    setTimeout(() => focusables()[1]?.focus() || focusables()[0]?.focus(), 30)
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab') return
      const list = [...focusables()]
      const first = list[0]
      const last = list.at(-1)
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus())
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus())
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus?.()
    }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-[#050f27]/60 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.24 } }}
            exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
            className={`glass-3d relative max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl p-5 sm:rounded-3xl sm:p-6 ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span aria-hidden="true" className="gold-rule mb-2 block w-10" />
                <h2 className="text-xl">{title}</h2>
              </div>
              <button onClick={onClose} className="icon-btn -me-2 -mt-2 text-ink-600" aria-label={t('common.close')}><X className="h-5 w-5" aria-hidden /></button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/** Like toggle with animated count. */
export function LikeButton({ liked, count, onToggle, light = false }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={liked}
      aria-label={liked ? t('ui.unlike') : t('ui.like')}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums transition-colors ${liked ? 'bg-terracotta-50 text-terracotta-700' : light ? 'text-navy-100 hover:bg-white/10' : 'text-ink-600 hover:bg-ink-100'}`}
    >
      <motion.span animate={liked && !reduce ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.3 }} className="inline-flex">
        <Heart className={`h-5 w-5 ${liked ? 'fill-terracotta-600 stroke-terracotta-600' : ''}`} aria-hidden />
      </motion.span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={count} initial={{ y: liked ? 8 : -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: liked ? -8 : 8, opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.18 }}>
          {count}
        </motion.span>
      </AnimatePresence>
    </button>
  )
}

/** 1-5 star rating. Interactive when onRate is set: hover preview, arrow keys, click the same star to keep. */
export function StarRating({ value = 0, onRate, size = 'md', label }) {
  const { t } = useTranslation()
  const [hover, setHover] = useState(0)
  const px = size === 'sm' ? 'h-4 w-4' : 'h-6 w-6'
  const shown = hover || value
  if (!onRate)
    return (
      <span className="inline-flex items-center gap-0.5" role="img" aria-label={t('ui.starsValue', { value: Number(value).toFixed(1) })}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={`${px} ${i <= Math.round(value) ? 'fill-gold-400 stroke-gold-500' : 'fill-ink-100 stroke-ink-300'}`} aria-hidden />
        ))}
      </span>
    )
  return (
    <div role="radiogroup" aria-label={label || t('ui.rateIt')} className="inline-flex items-center" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={t('ui.starN', { count: i })}
          tabIndex={value ? (value === i ? 0 : -1) : i === 1 ? 0 : -1}
          onMouseEnter={() => setHover(i)}
          onClick={() => onRate(i)}
          onKeyDown={(e) => {
            const dir = document.documentElement.dir === 'rtl' ? -1 : 1
            if (['ArrowRight', 'ArrowUp'].includes(e.key)) (e.preventDefault(), onRate(Math.min(5, Math.max(1, value + (e.key === 'ArrowUp' ? 1 : dir)))))
            if (['ArrowLeft', 'ArrowDown'].includes(e.key)) (e.preventDefault(), onRate(Math.max(1, value - (e.key === 'ArrowDown' ? 1 : dir))))
          }}
          className="inline-flex h-11 w-9 items-center justify-center rounded-lg"
        >
          <Star className={`${px} transition-transform duration-150 ${i <= shown ? 'fill-gold-400 stroke-gold-500' : 'fill-transparent stroke-ink-300'} ${hover === i ? 'scale-110' : ''}`} aria-hidden />
        </button>
      ))}
    </div>
  )
}

export function VerifiedBadge({ className = '' }) {
  const { t } = useTranslation()
  return <BadgeCheck className={`h-5 w-5 fill-emerald-600 stroke-white ${className}`} aria-label={t('ui.verified')} role="img" />
}
